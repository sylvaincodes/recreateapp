import { BadRequestException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TemplatesService } from "./templates.service.js";

function makeService(prisma: Record<string, unknown>) {
  return new TemplatesService(
    prisma as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
}

const invalidTextInput = {
  key: "subject",
  type: "TEXT",
  label: "Subject",
  required: true,
  sortOrder: 0,
  mapsTo: "PROMPT_TEXT",
  config: { defaultValue: "{{subject}}" },
};

describe("TemplatesService input default validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects an invalid default when saving a template", async () => {
    const service = makeService({});

    await expect(
      service.createTemplate("user-1", {
        name: "Template",
        slug: "template",
        modelId: "00000000-0000-0000-0000-000000000001",
        aspectRatio: "16:9",
        durationSeconds: 5,
        promptTemplate: "Subject: {{subject}}",
        publishImmediately: false,
        inputs: [invalidTextInput],
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects an invalid default again when publishing", async () => {
    const prisma = {
      template: {
        findUnique: vi.fn().mockResolvedValue({
          id: "template-1",
          draftVersion: {
            id: "version-1",
            modelId: "model-1",
            promptTemplate: "Subject: {{subject}}",
            inputs: [invalidTextInput],
          },
          versions: [],
        }),
      },
      model: {
        findUnique: vi.fn().mockResolvedValue({
          id: "model-1",
          isActive: true,
          capabilities: {},
        }),
      },
    };
    const service = makeService(prisma);

    await expect(
      service.validatePublish("template-1"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
