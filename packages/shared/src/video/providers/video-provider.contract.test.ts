import { fal } from "@fal-ai/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FalVideoAdapter } from "./fal-video.adapter.js";
import { KieVideoAdapter } from "./kie-video.adapter.js";
import { MockVideoAdapter } from "./mock-video.adapter.js";
import { VideoProviderError } from "./provider-error.js";
import type { SubmitVideoInput, VideoProvider } from "./types.js";

vi.mock("@fal-ai/client", () => ({
  fal: {
    config: vi.fn(),
    queue: {
      submit: vi.fn(),
      status: vi.fn(),
      result: vi.fn(),
    },
  },
}));

const falSubmit = fal.queue.submit as unknown as ReturnType<typeof vi.fn>;
const falStatus = fal.queue.status as unknown as ReturnType<typeof vi.fn>;
const falResult = fal.queue.result as unknown as ReturnType<typeof vi.fn>;

const kieFetch = vi.fn();
vi.stubGlobal("fetch", kieFetch);

function kieResponse(body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: true,
    status: 200,
    text: async () => text,
    json: async () => body,
  } as Response;
}

const input: SubmitVideoInput = {
  providerKey: "FAL",
  endpointId: "fal-model",
  capabilities: {
    promptField: "prompt",
    negativePromptField: "negative_prompt",
    aspectRatioField: "aspect_ratio",
    durationField: "duration",
    durationValueType: "string",
    resolutionField: "resolution",
    referenceImagesField: "images",
    referenceImagesIsArray: true,
    sourceVideoField: "video",
    sourceVideoIsArray: false,
    extraParams: { seed: 42 },
  },
  templateVersion: {
    promptTemplate: "template prompt",
    negativePrompt: "blurry",
    aspectRatio: "16:9",
    durationSec: 5,
    resolution: "720p",
    inputs: [
      { key: "image", type: "IMAGE", mapsTo: "REFERENCE_IMAGE" },
      { key: "source", type: "VIDEO", mapsTo: "START_FRAME" },
    ],
  },
  inputValues: {
    image: "https://user.example.com/photo.jpg",
    source: "https://user.example.com/video.mp4",
  },
  compiledPrompt: "compiled prompt",
};

const secretMarkers = [
  "fal_key_secret",
  "kie_key_secret",
  "https://user.example.com/photo.jpg",
  "private prompt text",
];

interface AdapterCase {
  name: string;
  create: () => VideoProvider;
  createAmbiguous: () => VideoProvider;
  createFailing: () => VideoProvider;
}

const adapterCases: AdapterCase[] = [
  {
    name: "MockVideoAdapter",
    create: () =>
      new MockVideoAdapter({
        requestIds: ["req-1"],
        pollSteps: [{ status: "COMPLETED", outputUrl: "https://out.example.com/video.mp4" }],
        videoUrl: "https://out.example.com/video.mp4",
      }),
    createAmbiguous: () => new MockVideoAdapter({ ambiguousSubmit: true }),
    createFailing: () =>
      new MockVideoAdapter({ submitErrorCode: "PROVIDER_JOB_FAILED" }),
  },
  {
    name: "FalVideoAdapter",
    create: () => {
      falSubmit.mockResolvedValue({ request_id: "req-1" });
      falStatus.mockResolvedValue({
        status: "COMPLETED",
        video_url: "https://out.example.com/video.mp4",
      });
      falResult.mockResolvedValue({
        data: { video: { url: "https://out.example.com/video.mp4" } },
      });
      return new FalVideoAdapter("fal_key_secret");
    },
    createAmbiguous: () => {
      falSubmit.mockResolvedValue({});
      return new FalVideoAdapter("fal_key_secret");
    },
    createFailing: () => {
      falSubmit.mockRejectedValue(new Error(`failed: ${secretMarkers.join(" ")}`));
      return new FalVideoAdapter("fal_key_secret");
    },
  },
  {
    name: "KieVideoAdapter",
    create: () => {
      kieFetch.mockImplementation(async (url: string) =>
        String(url).includes("createTask")
          ? kieResponse({ code: 200, data: { taskId: "req-1" } })
          : kieResponse({
              code: 200,
              data: {
                state: "success",
                resultJson: JSON.stringify({
                  resultUrls: ["https://out.example.com/video.mp4"],
                }),
              },
            }),
      );
      return new KieVideoAdapter({
        credentials: "kie_key_secret",
        providerKey: "KIE",
      });
    },
    createAmbiguous: () => {
      kieFetch.mockResolvedValue(kieResponse({ code: 200, data: {} }));
      return new KieVideoAdapter({
        credentials: "kie_key_secret",
        providerKey: "KIE",
      });
    },
    createFailing: () => {
      kieFetch.mockRejectedValue(new Error(`failed: ${secretMarkers.join(" ")}`));
      return new KieVideoAdapter({
        credentials: "kie_key_secret",
        providerKey: "KIE",
      });
    },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

for (const adapterCase of adapterCases) {
  describe(`${adapterCase.name} contract`, () => {
    it("submits and returns a request id", async () => {
      const result = await adapterCase.create().submit(input);
      expect(result).toMatchObject({ requestId: "req-1", ambiguous: false });
    });

    it("preserves ambiguous submissions when no request id is returned", async () => {
      const result = await adapterCase.createAmbiguous().submit(input);
      expect(result.ambiguous).toBe(true);
      expect(result.requestId).toBeNull();
    });

    it("polls completed status and extracts an output URL", async () => {
      const provider = adapterCase.create();
      const submitResult = await provider.submit(input);
      const pollResult = await provider.poll({
        providerKey: "FAL",
        endpointId: input.endpointId,
        requestId: submitResult.requestId ?? "req-1",
      });

      expect(pollResult.status).toBe("COMPLETED");
      expect(pollResult.outputUrl).toBe("https://out.example.com/video.mp4");
    });

    it("returns a sanitized video URL from getResult", async () => {
      const provider = adapterCase.create();
      const result = await provider.getResult({
        providerKey: "FAL",
        endpointId: input.endpointId,
        requestId: "req-1",
      });

      expect(result.videoUrl).toBe("https://out.example.com/video.mp4");
    });

    it("surfaces typed errors without leaking provider details", async () => {
      const provider = adapterCase.createFailing();

      await expect(provider.submit(input)).rejects.toMatchObject({
        code: "PROVIDER_JOB_FAILED",
      });

      try {
        await provider.submit(input);
      } catch (error) {
        const providerError = error as VideoProviderError;
        for (const marker of secretMarkers) {
          expect(providerError.message).not.toContain(marker);
        }
        expect(providerError.message).not.toContain("https://");
      }
    });
  });
}

describe("FalVideoAdapter input mapping", () => {
  it("maps capabilities, references, source video, and extra params", async () => {
    falSubmit.mockResolvedValue({ request_id: "req-1" });
    const provider = new FalVideoAdapter("fal_key_secret");

    await provider.submit(input);

    expect(falSubmit).toHaveBeenCalledWith("fal-model", {
      input: {
        prompt: "compiled prompt",
        negative_prompt: "blurry",
        aspect_ratio: "16:9",
        duration: "5",
        resolution: "720p",
        images: ["https://user.example.com/photo.jpg"],
        video: "https://user.example.com/video.mp4",
        seed: 42,
      },
    });
  });

  it("fails closed when configured without credentials", async () => {
    const provider = new FalVideoAdapter("");

    await expect(provider.submit(input)).rejects.toMatchObject({
      code: "PROVIDER_MISCONFIGURED",
    });
    expect(falSubmit).not.toHaveBeenCalled();
  });
});
