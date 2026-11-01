import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { StorageService } from "../storage/storage.service.js";

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async getAll() {
    const assets = await this.prisma.asset.findMany({
      orderBy: { createdAt: "desc" },
    });
    return assets.map((asset) => this.withPublicUrl(asset));
  }

  async getById(id: string) {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
    });
    if (!asset) {
      throw new NotFoundException(`Asset ${id} not found`);
    }
    return this.withPublicUrl(asset);
  }

  private withPublicUrl<T extends { storageKey: string }>(asset: T) {
    let publicUrl: string | null = null;
    try {
      publicUrl = this.storage.publicUrlForKey(asset.storageKey);
    } catch {
      publicUrl = null;
    }
    return { ...asset, publicUrl };
  }
}
