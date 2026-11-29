import { Injectable, Logger } from "@nestjs/common";
import {
  applyWatermark,
  sanitizeLogText,
  secretsFromUrl,
  toArrayBufferBody,
} from "@repo/shared/video";
import { join } from "node:path";
import { PrismaService } from "../prisma/prisma.service.js";
import { StorageService } from "./storage.service.js";


@Injectable()
export class OutputStorageService {

  private readonly logger = new Logger(OutputStorageService.name);

  private get isDev(): boolean {
    return process.env.NODE_ENV !== "production";
  }

  private devLog(message: string): void {
    if (!this.isDev) return;
    this.logger.debug(`[DEV] ${message}`);
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async uploadVideo(
    userId: string,
    videoUrl: string,
    generationId: string,
    watermarked: boolean,
  ): Promise<string> {
    const response = await fetch(videoUrl);
    if (!response.ok) {
      if (this.isDev) {
        const body = await response.text().catch(() => "");
        this.logger.warn(
          `[DEV] Output video download failed generation=${generationId} status=${response.status} body=${sanitizeLogText(body) ?? "[empty]"}`,
        );
      }
      throw new Error(`Failed to download video from FAL: ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "video/mp4";
    let uploadBytes: Uint8Array = new Uint8Array(await response.arrayBuffer());
    let uploadContentType = contentType;

    if (watermarked) {
      const watermarkPath =
        process.env.WATERMARK_PATH ?? join(process.cwd(), "assets", "watermark.png");
      const watermarkedVideo = await applyWatermark({
        input: uploadBytes,
        watermarkPath,
      });
      uploadBytes = watermarkedVideo.data;
      uploadContentType = "video/mp4";
    }

    const loggedContentType =
      sanitizeLogText(uploadContentType) ?? "unknown";

    this.devLog(
      `R2 presign generation=${generationId} bytes=${uploadBytes.byteLength} contentType=${loggedContentType}`,
    );

    const presigned = await this.storage.presign(
      {
        fileName: `generation-${generationId}.mp4`,
        contentType: uploadContentType,
        kind: "output",
        size: uploadBytes.byteLength,
      },
      userId,
    );

    this.devLog(
      `R2 PUT generation=${generationId} bytes=${uploadBytes.byteLength} contentType=${loggedContentType}`,
    );

    // Never log the presigned URL; it contains signed credentials.
    const putResponse = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: toArrayBufferBody(uploadBytes),
      headers: { "Content-Type": uploadContentType },
    });

    if (!putResponse.ok) {
      if (this.isDev) {
        const body = await putResponse.text().catch(() => "");
        const responseType =
          sanitizeLogText(putResponse.headers.get("content-type") ?? "") ??
          "unknown";
        this.logger.warn(
          `[DEV] R2 PUT failed generation=${generationId} status=${putResponse.status} contentType=${responseType} bytes=${uploadBytes.byteLength} body=${sanitizeLogText(body, secretsFromUrl(presigned.uploadUrl)) ?? "[empty]"}`,
        );
      }
      throw new Error(`Failed to upload video to R2: ${putResponse.status}`);
    }

    this.devLog(`R2 PUT ok generation=${generationId} status=${putResponse.status}`);

    const completed = await this.storage.complete(
      { key: presigned.key },
      userId,
    );

    this.devLog(
      `R2 complete generation=${generationId} hasAssetId=${Boolean(completed.assetId)}`,
    );

    return completed.assetId;
  }
}

