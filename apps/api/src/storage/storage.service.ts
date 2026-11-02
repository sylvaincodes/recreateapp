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
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CompleteUploadDto,
  PresignUploadDto,
} from "./storage.schemas.js";

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
}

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

  private assetKindForKey(key: string): AssetKind {
    return key.startsWith("poster/") ? AssetKind.POSTER : AssetKind.PREVIEW;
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
      ...(input.size ? { ContentLength: input.size } : {}),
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

    const existing = await this.prisma.asset.findFirst({
      where: { storageKey: input.key },
    });

    const asset =
      existing ??
      (await this.prisma.asset.create({
        data: {
          owner,
          kind: this.assetKindForKey(input.key),
          bucket: "PUBLIC",
          storageKey: input.key,
          mimeType: contentType ?? "application/octet-stream",
          size: size ?? 0,
        },
      }));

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
