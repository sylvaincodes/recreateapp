import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AssetKind } from "@prisma/client";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  DEFAULT_REFERENCE_IMAGE_LIMITS,
  referenceImageFormatFromMimeType,
  resolveReferenceImageLimits,
  type ReferenceImageLimits,
} from "@repo/shared";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CompleteUploadDto,
  PresignUploadDto,
  ReferenceImagePresignDto,
} from "./storage.schemas.js";
import { allowedContentTypes } from "./storage.schemas.js";
import {
  inspectImageBytes,
  type InspectedImage,
} from "./image-inspection.js";

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
}

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;

function sanitizeFileName(fileName: string) {
  const extension = extname(fileName).toLowerCase().slice(0, 12);
  const base = fileName
    .slice(0, fileName.length - extension.length)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return `${base || "asset"}${extension}`;
}

@Injectable()
export class StorageService {
  private client?: S3Client;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private getConfig(): R2Config {
    const accountId = this.config.get<string>("R2_ACCOUNT_ID");
    const accessKeyId = this.config.get<string>("R2_ACCESS_KEY_ID");
    const secretAccessKey = this.config.get<string>("R2_SECRET_ACCESS_KEY");
    const bucket = this.config.get<string>("R2_PUBLIC_BUCKET");
    const publicBaseUrl = this.config.get<string>("R2_PUBLIC_URL");

    if (
      !accountId ||
      !accessKeyId ||
      !secretAccessKey ||
      !bucket ||
      !publicBaseUrl
    ) {
      throw new ServiceUnavailableException(
        "R2 storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, and R2_PUBLIC_BASE_URL.",
      );
    }

    return {
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket,
      publicBaseUrl: publicBaseUrl.replace(/\/+$/, ""),
    };
  }

  private getClient(config: R2Config) {
    this.client ??= new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    return this.client;
  }

  private publicUrl(config: R2Config, key: string) {
    return `${config.publicBaseUrl}/${key
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
  }

  publicUrlForKey(key: string) {
    return this.publicUrl(this.getConfig(), key);
  }

  storageKeyFromPublicUrl(url: string): string | null {
    try {
      const parsed = new URL(url);
      const base = new URL(this.getConfig().publicBaseUrl);
      if (parsed.origin !== base.origin) return null;

      const basePath = base.pathname.replace(/\/+$/, "");
      const prefix = basePath ? `${basePath}/` : "/";
      if (!parsed.pathname.startsWith(prefix)) return null;

      return parsed.pathname
        .slice(prefix.length)
        .split("/")
        .map((segment) => decodeURIComponent(segment))
        .join("/");
    } catch {
      return null;
    }
  }

  private assetKindForKey(key: string): AssetKind {
    if (key.startsWith("poster/")) return AssetKind.POSTER;
    return AssetKind.PREVIEW;
  }

  private async referenceImageLimitsForModel(
    modelId?: string,
  ): Promise<ReferenceImageLimits> {
    if (!modelId) return DEFAULT_REFERENCE_IMAGE_LIMITS;

    const model = await this.prisma.model.findFirst({
      where: {
        OR: [{ id: modelId }, { modelId }],
      },
      select: { capabilities: true },
    });
    if (!model) {
      throw new BadRequestException("Model is not available");
    }

    return resolveReferenceImageLimits(model.capabilities as {
      referenceImageLimits?: ReferenceImageLimits | null;
    });
  }

  async presignReferenceImage(input: ReferenceImagePresignDto, owner: string) {
    const limits = await this.referenceImageLimitsForModel(input.modelId);
    const format = referenceImageFormatFromMimeType(input.contentType);
    if (!format || !limits.allowedFormats.includes(format)) {
      throw new BadRequestException(
        "Reference image must be a JPEG, PNG, WebP, or GIF file.",
      );
    }
    if (
      input.size !== undefined &&
      input.size > limits.maxFileSizeBytes
    ) {
      throw new BadRequestException(
        `Reference image must be smaller than ${Math.round(
          limits.maxFileSizeBytes / 1_000_000,
        )} MB.`,
      );
    }

    return this.presign(input, owner);
  }

  async presign(input: PresignUploadDto, owner: string) {
    const config = this.getConfig();
    void this.cleanupExpired().catch(() => undefined);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const key = `${input.kind}/${year}/${month}/${randomUUID()}-${sanitizeFileName(input.fileName)}`;
    const expiresIn = 600;

    const command = new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ContentType: input.contentType,
      ...(input.size !== undefined ? { ContentLength: input.size } : {}),
    });

    const uploadUrl = await getSignedUrl(this.getClient(config), command, {
      expiresIn,
    });

    await this.prisma.uploadSession.create({
      data: {
        owner,
        kind: input.kind,
        storageKey: key,
        expiresAt: new Date(Date.now() + expiresIn * 1000),
      },
    });

    return {
      key,
      uploadUrl,
      publicUrl: this.publicUrl(config, key),
      expiresIn,
    };
  }

  private async readObjectBytes(
    config: R2Config,
    key: string,
    maxBytes: number,
  ): Promise<Uint8Array> {
    const result = await this.getClient(config).send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: key,
      }),
    );
    if (!result.Body) {
      throw new BadRequestException("Uploaded image could not be read");
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
      const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      total += bytes.byteLength;
      if (total > maxBytes) {
        throw new BadRequestException("Uploaded image is too large");
      }
      chunks.push(bytes);
    }

    const combined = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return combined;
  }

  async complete(input: CompleteUploadDto, owner: string) {
    const config = this.getConfig();

    const session = await this.prisma.uploadSession.findUnique({
      where: { storageKey: input.key },
    });
    if (!session) {
      throw new BadRequestException("Upload session was not found");
    }
    if (session.owner !== owner) {
      throw new NotFoundException("Upload session was not found");
    }
    if (!session.completedAt && session.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException(
        "Upload session expired. Request a new upload URL.",
      );
    }

    let size: number | null = null;
    let contentType: string | null = null;

    try {
      const head = await this.getClient(config).send(
        new HeadObjectCommand({
          Bucket: config.bucket,
          Key: input.key,
        }),
      );
      size = head.ContentLength ?? null;
      contentType = head.ContentType ?? null;
    } catch {
      throw new NotFoundException("Uploaded object was not found");
    }

    if (
      !contentType ||
      !allowedContentTypes.includes(
        contentType as (typeof allowedContentTypes)[number],
      )
    ) {
      throw new BadRequestException("Uploaded file type is not supported");
    }
    if (size === null || size <= 0 || size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException("Uploaded file size is not supported");
    }

    let image: InspectedImage | undefined;
    if (contentType.startsWith("image/")) {
      const expectedFormat = referenceImageFormatFromMimeType(contentType);
      if (!expectedFormat) {
        throw new BadRequestException("Uploaded image type is not supported");
      }

      const maxBytes =
        session.kind === "reference_image"
          ? DEFAULT_REFERENCE_IMAGE_LIMITS.maxFileSizeBytes
          : MAX_UPLOAD_BYTES;
      if (size > maxBytes) {
        throw new BadRequestException("Uploaded image is too large");
      }

      const bytes = await this.readObjectBytes(config, input.key, maxBytes);
      image = await inspectImageBytes(bytes);
      if (image.format !== expectedFormat) {
        throw new BadRequestException(
          "Uploaded file type does not match its contents",
        );
      }
    }

    const existing = await this.prisma.asset.findFirst({
      where: { storageKey: input.key },
    });
    if (existing && existing.owner !== owner) {
      throw new NotFoundException("Asset was not found");
    }

    const metadata = {
      mimeType: contentType,
      size,
      width: image?.width ?? null,
      height: image?.height ?? null,
      format: image?.format ?? null,
    };

    const asset = existing
      ? await this.prisma.asset.update({
          where: { id: existing.id },
          data: metadata,
        })
      : await this.prisma.asset.create({
          data: {
            owner,
            kind: this.assetKindForKey(input.key),
            bucket: "PUBLIC",
            storageKey: input.key,
            ...metadata,
          },
        });

    if (!session.completedAt) {
      await this.prisma.uploadSession.update({
        where: { id: session.id },
        data: { completedAt: new Date() },
      });
    }

    return {
      assetId: asset.id,
      key: asset.storageKey,
      publicUrl: this.publicUrl(config, asset.storageKey),
      size,
      contentType,
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
    };
  }

  async cleanupExpired(): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.uploadSession.findMany({
      where: {
        completedAt: null,
        expiresAt: { lt: now },
      },
      take: 50,
    });

    if (expired.length === 0) return 0;

    const config = this.getConfig();
    let removed = 0;

    for (const session of expired) {
      try {
        await this.getClient(config).send(
          new DeleteObjectCommand({
            Bucket: config.bucket,
            Key: session.storageKey,
          }),
        );
        removed += 1;
      } catch {
        // The object may never have been uploaded; still expire the session.
      }
    }

    await this.prisma.uploadSession.deleteMany({
      where: { id: { in: expired.map((session) => session.id) } },
    });

    return removed;
  }
}
