import {
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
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
  ): Promise<string> {
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error(`Failed to download video from FAL: ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "video/mp4";
    const buffer = await response.arrayBuffer();

    const presigned = await this.storage.presign(
      {
        fileName: `generation-${generationId}.mp4`,
        contentType: contentType as any,
        kind: "output",
        size: buffer.byteLength,
      },
      userId,
    );

    const putResponse = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: Buffer.from(buffer),
      headers: { "Content-Type": contentType },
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

