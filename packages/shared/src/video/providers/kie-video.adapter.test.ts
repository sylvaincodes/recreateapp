import { beforeEach, describe, expect, it, vi } from "vitest";
import { KieVideoAdapter } from "./kie-video.adapter.js";
import type { VideoProviderError } from "./provider-error.js";
import type { SubmitVideoInput } from "./types.js";

const fetchMock = vi.hoisted(() => vi.fn());
vi.stubGlobal("fetch", fetchMock);

function kieResponse(body: unknown, status = 200): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => body,
  } as Response;
}

const input: SubmitVideoInput = {
  providerKey: "KIE",
  endpointId: "bytedance/seedance-2-mini",
  capabilities: {
    promptField: "prompt",
    aspectRatioField: "aspect_ratio",
    durationField: "duration",
    durationValueType: "number",
    resolutionField: "resolution",
    referenceImagesField: "reference_image_urls",
    referenceImagesIsArray: true,
    sourceVideoField: "reference_video_urls",
    sourceVideoIsArray: true,
    extraParams: { generate_audio: true, nsfw_checker: false },
  },
  templateVersion: {
    promptTemplate: "template prompt",
    aspectRatio: "16:9",
    durationSec: 5,
    resolution: "480p",
    inputs: [
      { key: "hero", type: "IMAGE", mapsTo: "REFERENCE_IMAGE" },
      { key: "clip", type: "VIDEO", mapsTo: "START_FRAME" },
    ],
  },
  inputValues: {
    hero: "https://user.example.com/hero.jpg",
    clip: "https://user.example.com/clip.mp4",
  },
  compiledPrompt: "Bake a pie like @Image 1",
};

function adapter(): KieVideoAdapter {
  return new KieVideoAdapter({
    credentials: "kie_key_secret",
    providerKey: "KIE",
  });
}

describe("KieVideoAdapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits a KIE task with bearer auth and mapped capabilities", async () => {
    fetchMock.mockResolvedValue(
      kieResponse({ code: 200, data: { taskId: "task-1" } }),
    );

    const result = await adapter().submit(input);

    expect(result).toEqual({ requestId: "task-1", ambiguous: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.kie.ai/api/v1/jobs/createTask");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer kie_key_secret",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      model: "bytedance/seedance-2-mini",
      input: {
        prompt: "Bake a pie like @Image 1",
        aspect_ratio: "16:9",
        duration: 5,
        resolution: "480p",
        reference_image_urls: ["https://user.example.com/hero.jpg"],
        reference_video_urls: ["https://user.example.com/clip.mp4"],
        generate_audio: true,
        nsfw_checker: false,
      },
    });
  });

  it("omits duration for models that reject it when a source video is present", async () => {
    fetchMock.mockResolvedValue(
      kieResponse({ code: 200, data: { taskId: "task-2" } }),
    );

    const editInput: SubmitVideoInput = {
      ...input,
      endpointId: "google/gemini-omni-flash-1.2",
      capabilities: {
        ...input.capabilities,
        sourceVideoField: "video_list",
        omitDurationWhenSourceVideo: true,
      },
      referenceVideoUrls: ["https://user.example.com/source.mp4"],
      inputValues: { hero: "https://user.example.com/hero.jpg" },
      templateVersion: {
        ...input.templateVersion,
        inputs: [
          { key: "hero", type: "IMAGE", mapsTo: "REFERENCE_IMAGE" },
        ],
      },
    };

    await adapter().submit(editInput);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(String(init.body));
    expect(payload.model).toBe("google/gemini-omni-flash-1.2");
    expect(payload.input).not.toHaveProperty("duration");
    expect(payload.input.video_list).toEqual([
      "https://user.example.com/source.mp4",
    ]);
  });

  it("rejects non-fetchable reference images before calling KIE", async () => {
    const invalidInput: SubmitVideoInput = {
      ...input,
      inputValues: {
        ...input.inputValues,
        hero: "data:image/png;base64,AAAA",
      },
    };

    await expect(adapter().submit(invalidInput)).rejects.toMatchObject({
      code: "PROVIDER_JOB_FAILED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records sanitized KIE error diagnostics for internal logging", async () => {
    fetchMock.mockResolvedValue(
      kieResponse({
        code: 422,
        msg: "Invalid reference_image_urls for data:image/png;base64,AAAA at https://user.example.com/hero.jpg",
      }),
    );

    let caught: VideoProviderError | undefined;
    try {
      await adapter().submit(input);
    } catch (error) {
      caught = error as VideoProviderError;
    }

    expect(caught?.code).toBe("PROVIDER_JOB_FAILED");
    expect(caught?.message).not.toContain("data:image");
    expect(caught?.diagnostic?.code).toBe(422);
    expect(caught?.diagnostic?.message).toContain("[redacted-data]");
    expect(caught?.diagnostic?.message).toContain("[redacted-url]");
    expect(caught?.diagnostic?.message).not.toContain("AAAA");
    expect(caught?.diagnostic?.fields).toEqual(
      expect.arrayContaining(["code", "msg"]),
    );
  });

  it("diagnoses a createTask response without a taskId", async () => {
    fetchMock.mockResolvedValue(
      kieResponse({ code: 200, data: { state: "waiting" } }),
    );

    const result = await adapter().submit(input);

    expect(result.ambiguous).toBe(true);
    expect(result.errorCode).toBe("PROVIDER_JOB_FAILED");
    expect(result.diagnostic?.code).toBe(200);
    expect(result.diagnostic?.message).toContain("Missing taskId");
    expect(result.diagnostic?.fields).toEqual(
      expect.arrayContaining(["code", "data", "data.state"]),
    );
  });

  it("maps a successful task to COMPLETED with the first result URL", async () => {
    fetchMock.mockResolvedValue(
      kieResponse({
        code: 200,
        data: {
          state: "success",
          resultJson: JSON.stringify({
            resultUrls: ["https://out.example.com/video.mp4"],
          }),
        },
      }),
    );

    const result = await adapter().poll({
      providerKey: "KIE",
      endpointId: input.endpointId,
      requestId: "task-1",
    });

    expect(result.status).toBe("COMPLETED");
    expect(result.outputUrl).toBe("https://out.example.com/video.mp4");
    expect(result.costMicros).toBeNull();
  });

  it("maps a failed task without exposing provider error text", async () => {
    fetchMock.mockResolvedValue(
      kieResponse({
        code: 200,
        data: {
          state: "fail",
          failCode: "500",
          failMsg: "kie_key_secret internal failure",
        },
      }),
    );

    const result = await adapter().poll({
      providerKey: "KIE",
      endpointId: input.endpointId,
      requestId: "task-1",
    });

    expect(result.status).toBe("FAILED");
    expect(result.error).toBe("Video provider job failed.");
    expect(result.error).not.toContain("kie_key_secret");
    expect(result.diagnostic?.failCode).toBe("500");
    expect(result.diagnostic?.message).not.toContain("kie_key_secret");
  });

  it("maps KIE error codes to typed provider errors", async () => {
    fetchMock.mockResolvedValue(kieResponse({ code: 401, msg: "Unauthorized" }));
    await expect(adapter().submit(input)).rejects.toMatchObject({
      code: "PROVIDER_MISCONFIGURED",
    });

    fetchMock.mockResolvedValue(kieResponse({ code: 429, msg: "Rate limited" }));
    await expect(adapter().submit(input)).rejects.toMatchObject({
      code: "PROVIDER_RATE_LIMITED",
    });
  });

  it("treats a submission timeout as ambiguous", async () => {
    const abortError = new Error("aborted");
    abortError.name = "AbortError";
    fetchMock.mockRejectedValue(abortError);

    const result = await adapter().submit(input);

    expect(result).toEqual({
      requestId: null,
      ambiguous: true,
      errorCode: "PROVIDER_TIMEOUT",
    });
  });

  it("rejects a missing API key before any request", async () => {
    const provider = new KieVideoAdapter({ providerKey: "KIE" });

    await expect(provider.submit(input)).rejects.toMatchObject({
      code: "PROVIDER_MISCONFIGURED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
