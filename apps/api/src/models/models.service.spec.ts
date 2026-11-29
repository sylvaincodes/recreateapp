import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { ModelsService } from "./models.service.js";

const findMany = vi.fn();
const prisma = { model: { findMany } } as unknown as PrismaService;
const service = new ModelsService(prisma);

function modelRow(id: string, isActive = true) {
  return {
    id,
    providerKey: "FAL" as const,
    modelId: `fal-ai/${id}`,
    displayName: `Model ${id}`,
    capabilities: { mode: "TEXT_TO_VIDEO" },
    isActive,
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
  };
}

describe("ModelsService.getPage", () => {
  beforeEach(() => {
    findMany.mockReset();
  });

  it("fetches limit + 1 rows and derives the next cursor", async () => {
    const rows = [modelRow("model-1"), modelRow("model-2")];
    findMany.mockResolvedValue(rows);

    const page = await service.getPage({ limit: 1 });

    expect(findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { createdAt: "desc" },
      take: 2,
    });
    expect(page).toEqual({
      items: [rows[0]],
      nextCursor: "model-1",
    });
  });

  it("applies status, mode, provider and cursor filters before paging", async () => {
    const rows = [modelRow("model-11", false), modelRow("model-12", false)];
    findMany.mockResolvedValue(rows);

    const page = await service.getPage({
      status: "inactive",
      mode: "TEXT_TO_VIDEO",
      provider: "kie",
      limit: 1,
      cursor: "model-10",
    });

    expect(findMany).toHaveBeenCalledWith({
      where: {
        isActive: false,
        capabilities: { path: ["mode"], equals: "TEXT_TO_VIDEO" },
        providerKey: "KIE",
      },
      orderBy: { createdAt: "desc" },
      take: 2,
      cursor: { id: "model-10" },
      skip: 1,
    });
    expect(page).toEqual({
      items: [rows[0]],
      nextCursor: "model-11",
    });
  });

  it("rejects unknown provider filters without querying the database", async () => {
    await expect(
      service.getPage({ provider: "NOT_A_PROVIDER" }),
    ).rejects.toThrow("Invalid provider filter");
    expect(findMany).not.toHaveBeenCalled();
  });
});
