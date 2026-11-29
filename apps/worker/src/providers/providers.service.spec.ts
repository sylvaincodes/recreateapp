import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createVideoProviderRegistry,
  MockVideoAdapter,
} from "@repo/shared/video";
import { ProvidersService } from "./providers.service.js";

const generation = {
  providerKey: "FAL",
  model: {
    modelId: "endpoint-1",
    capabilities: {},
  },
  templateVersion: {
    promptTemplate: "hello",
    inputs: [],
  },
  inputValuesJson: {},
};

describe("ProvidersService registry delegation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves only the generation provider and never falls back", async () => {
    const falAdapter = new MockVideoAdapter({ providerKey: "FAL" });
    const submit = vi.spyOn(falAdapter, "submit");
    const service = new ProvidersService(
      createVideoProviderRegistry([falAdapter]),
    );

    await expect(
      service.submit({ ...generation, providerKey: "KIE" }),
    ).rejects.toMatchObject({ code: "PROVIDER_NOT_REGISTERED" });
    expect(submit).not.toHaveBeenCalled();
  });

  it("passes the model endpoint id and compiled prompt to the adapter", async () => {
    const falAdapter = new MockVideoAdapter({ providerKey: "FAL" });
    const submit = vi.spyOn(falAdapter, "submit");
    const service = new ProvidersService(
      createVideoProviderRegistry([falAdapter]),
    );

    const result = await service.submit(generation);

    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        providerKey: "FAL",
        endpointId: "endpoint-1",
        compiledPrompt: "hello",
      }),
    );
    expect(result).toEqual({ requestId: "mock-request-1", ambiguous: false, errorCode: undefined });
  });

  it("passes the model endpoint id to polling and exposes provider cost", async () => {
    const falAdapter = new MockVideoAdapter({
      providerKey: "FAL",
      costMicros: 1_234,
    });
    const poll = vi.spyOn(falAdapter, "poll");
    const service = new ProvidersService(
      createVideoProviderRegistry([falAdapter]),
    );

    const result = await service.poll("request-1", "FAL", "endpoint-1");

    expect(poll).toHaveBeenCalledWith(
      expect.objectContaining({
        providerKey: "FAL",
        endpointId: "endpoint-1",
        requestId: "request-1",
      }),
    );
    expect(result.costMicros).toBe(1_234);
  });
});
