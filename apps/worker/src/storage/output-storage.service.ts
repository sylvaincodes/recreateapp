import { Injectable, Logger } from "@nestjs/common";
import { applyWatermark } from "@repo/shared/video";
import { join } from "node:path";
import { PrismaService } from "../prisma/prisma.service.js";
import { StorageService } from "./storage.service.js";


@Injectable()
export class OutputStorageService {

  private readonly logger = new Logger(OutputStorageService.name);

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

    const presigned = await this.storage.presign(
      {
        fileName: `generation-${generationId}.mp4`,
        contentType: uploadContentType,
        kind: "output",
        size: uploadBytes.byteLength,
      },
      userId,
    );

    const putResponse = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: uploadBytes,
      headers: { "Content-Type": uploadContentType },
    });

    if (!putResponse.ok) {
      throw new Error(`Failed to upload video to R2: ${putResponse.status}`);
    }

    const completed = await this.storage.complete(
      { key: presigned.key },
      userId,
    );

    return completed.assetId;
  }
}

