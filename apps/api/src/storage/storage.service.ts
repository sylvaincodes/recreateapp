import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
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

  constructor(private readonly config: ConfigService) {}

  private getConfig(): R2Config {
    const accountId = this.config.get<string>("R2_ACCOUNT_ID");
    const accessKeyId = this.config.get<string>("R2_ACCESS_KEY_ID");
    const secretAccessKey = this.config.get<string>("R2_SECRET_ACCESS_KEY");
    const bucket = this.config.get<string>("R2_BUCKET");
    const publicBaseUrl = this.config.get<string>("R2_PUBLIC_BASE_URL");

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

  async presign(input: PresignUploadDto) {
    const config = this.getConfig();
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const key = `${input.kind}/${year}/${month}/${randomUUID()}-${sanitizeFileName(input.fileName)}`;

    const command = new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ContentType: input.contentType,
      ...(input.size ? { ContentLength: input.size } : {}),
    });

    const uploadUrl = await getSignedUrl(this.getClient(config), command, {
      expiresIn: 600,
    });

    return {
      key,
      uploadUrl,
      publicUrl: this.publicUrl(config, key),
      expiresIn: 600,
    };
  }

  async complete(input: CompleteUploadDto) {
    const config = this.getConfig();

    try {
      const head = await this.getClient(config).send(
        new HeadObjectCommand({
          Bucket: config.bucket,
          Key: input.key,
        }),
      );

      return {
        key: input.key,
        publicUrl: this.publicUrl(config, input.key),
        size: head.ContentLength ?? null,
        contentType: head.ContentType ?? null,
      };
    } catch {
      throw new NotFoundException("Uploaded object was not found");
    }
  }
}
