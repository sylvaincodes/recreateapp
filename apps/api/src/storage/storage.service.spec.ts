import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException } from "@nestjs/common";
import sharp from "sharp";
import { StorageService } from "./storage.service.js";

const { s3Send, getSignedUrlMock } = vi.hoisted(() => ({
  s3Send: vi.fn(),
  getSignedUrlMock: vi.fn().mockResolvedValue("https://signed.example.com/put"),
}));

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: vi.fn(function (this: any) {
    this.send = s3Send;
  }),
  HeadObjectCommand: vi.fn(function (this: any, input: any) {
    this.input = input;
    this.commandName = "HeadObjectCommand";
  }),
  GetObjectCommand: vi.fn(function (this: any, input: any) {
    this.input = input;
    this.commandName = "GetObjectCommand";
  }),
  PutObjectCommand: vi.fn(function (this: any, input: any) {
    this.input = input;
    this.commandName = "PutObjectCommand";
  }),
  DeleteObjectCommand: vi.fn(function (this: any, input: any) {
    this.input = input;
    this.commandName = "DeleteObjectCommand";
  }),
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: getSignedUrlMock,
}));

const configValues: Record<string, string> = {
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "key",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_PUBLIC_BUCKET: "bucket",
  R2_PUBLIC_URL: "https://uploads.example.com",
};

const mockConfig = {
  get: vi.fn((key: string) => configValues[key]),
} as any;

const mockPrisma = {
  uploadSession: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    deleteMany: vi.fn(),
  },
  asset: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  model: {
    findFirst: vi.fn(),
  },
} as any;

const session = {
  id: "session-1",
  owner: "user-1",
  kind: "reference_image",
  storageKey: "reference_image/2026/11/hero.png",
  expiresAt: new Date(Date.now() + 60_000),
  completedAt: null,
  createdAt: new Date(),
};

function bodyFrom(bytes: Uint8Array) {
  return {
    async *[Symbol.asyncIterator]() {
      yield bytes;
    },
  };
}

async function pngBytes(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

async function jpegBytes(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .jpeg()
    .toBuffer();
  return new Uint8Array(buffer);
}

function headResult(contentType: string, bytes: Uint8Array) {
  return { ContentType: contentType, ContentLength: bytes.byteLength };
}

beforeEach(() => {
  vi.clearAllMocks();
  s3Send.mockReset();
  getSignedUrlMock.mockReset();
  getSignedUrlMock.mockResolvedValue("https://signed.example.com/put");
  mockPrisma.uploadSession.findMany.mockResolvedValue([]);
  mockPrisma.uploadSession.findUnique.mockResolvedValue(session);
  mockPrisma.asset.findFirst.mockResolvedValue(null);
  mockPrisma.asset.create.mockImplementation(async ({ data }: any) => ({
    id: "asset-1",
    ...data,
  }));
  mockPrisma.model.findFirst.mockResolvedValue({
    capabilities: {
      referenceImageLimits: {
        minWidth: 300,
        maxWidth: 6000,
        minHeight: 300,
        maxHeight: 6000,
        minAspectRatio: 0.4,
        maxAspectRatio: 2.5,
        maxFileSizeBytes: 1000,
        allowedFormats: ["jpeg", "png", "webp", "gif"],
      },
    },
  });
});

describe("StorageService reference image uploads", () => {
  it("resolves public URLs back to storage keys only for our bucket", () => {
    const service = new StorageService(mockConfig, mockPrisma);
    expect(
      service.storageKeyFromPublicUrl(
        "https://uploads.example.com/reference_image/2026/11/hero.png",
      ),
    ).toBe("reference_image/2026/11/hero.png");
    expect(
      service.storageKeyFromPublicUrl("https://external.example.com/hero.png"),
    ).toBeNull();
  });

  it("enforces the model's file-size limit during presign", async () => {
    const service = new StorageService(mockConfig, mockPrisma);

    await expect(
      service.presignReferenceImage(
        {
          fileName: "hero.png",
          contentType: "image/png",
          kind: "reference_image",
          modelId: "model-1",
          size: 1001,
        },
        "user-1",
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.uploadSession.create).not.toHaveBeenCalled();
  });

  it("resolves model limits by internal id or provider model id", async () => {
    const service = new StorageService(mockConfig, mockPrisma);

    const internalId = "9ea80516-6c86-4367-8012-313f67c19047";
    await service.presignReferenceImage(
      {
        fileName: "hero.png",
        contentType: "image/png",
        kind: "reference_image",
        modelId: internalId,
        size: 100,
      },
      "user-1",
    );
    expect(mockPrisma.model.findFirst).toHaveBeenLastCalledWith({
      where: {
        OR: [{ id: internalId }, { modelId: internalId }],
      },
      select: { capabilities: true },
    });

    const providerModelId = "bytedance/seedance-2-mini";
    await service.presignReferenceImage(
      {
        fileName: "hero.png",
        contentType: "image/png",
        kind: "reference_image",
        modelId: providerModelId,
        size: 100,
      },
      "user-1",
    );
    expect(mockPrisma.model.findFirst).toHaveBeenLastCalledWith({
      where: {
        OR: [{ id: providerModelId }, { modelId: providerModelId }],
      },
      select: { capabilities: true },
    });
  });

  it("stores verified image metadata on completion", async () => {
    const bytes = await pngBytes(600, 400);
    s3Send
      .mockResolvedValueOnce(headResult("image/png", bytes))
      .mockResolvedValueOnce({ Body: bodyFrom(bytes) });
    const service = new StorageService(mockConfig, mockPrisma);

    const result = await service.complete(
      { key: session.storageKey },
      "user-1",
    );

    expect(result).toMatchObject({
      width: 600,
      height: 400,
      format: "png",
      contentType: "image/png",
    });
    expect(mockPrisma.asset.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          width: 600,
          height: 400,
          format: "png",
        }),
      }),
    );
  });

  it("rejects a content type that does not match the object bytes", async () => {
    const bytes = await jpegBytes(600, 400);
    s3Send
      .mockResolvedValueOnce(headResult("image/png", bytes))
      .mockResolvedValueOnce({ Body: bodyFrom(bytes) });
    const service = new StorageService(mockConfig, mockPrisma);

    await expect(
      service.complete({ key: session.storageKey }, "user-1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.asset.create).not.toHaveBeenCalled();
    expect(mockPrisma.uploadSession.update).not.toHaveBeenCalled();
  });
});
