import { beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "@nestjs/common";
import type { ProviderKey } from "@prisma/client";
import { PROVIDER_UNAVAILABLE_MESSAGE } from "@repo/shared";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { ProviderConfigService } from "./provider-config.service.js";
import type { ProviderSpendReservationsService } from "./provider-spend-reservations.service.js";

type ConfigRow = {
  provider: ProviderKey;
  enabled: boolean;
  dailySpendCapMicros: bigint;
  disabledReason: string | null;
  disabledAt: Date | null;
  updatedBy: string | null;
  updatedAt: Date;
};

function makeConfig(overrides: Partial<ConfigRow> = {}): ConfigRow {
  return {
    provider: "FAL" as ProviderKey,
    enabled: true,
    dailySpendCapMicros: 1_000n,
    disabledReason: null,
    disabledAt: null,
    updatedBy: null,
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    ...overrides,
  };
}

function createHarness(initial: ConfigRow) {
  let current = initial;
  const prisma = {
    providerConfig: {
      findUnique: vi.fn(async () => current),
      findMany: vi.fn(async () => [current]),
      update: vi.fn(async ({ data }: { data: Partial<ConfigRow> }) => {
        current = { ...current, ...data };
        return current;
      }),
    },
  } as unknown as PrismaService;
  const reservations = {
    getSpendForProvider: vi.fn(async () => 0),
  } as unknown as ProviderSpendReservationsService;
  const auditLogs = { log: vi.fn(async () => undefined) } as unknown as AuditLogsService;

  return {
    service: new ProviderConfigService(prisma, reservations, auditLogs),
    reservations,
    auditLogs,
    getCurrent: () => current,
  };
}

describe("ProviderConfigService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("throws the generic unavailable message for a disabled provider", async () => {
    const harness = createHarness(
      makeConfig({ enabled: false, disabledReason: "maintenance" }),
    );

    await expect(harness.service.assertAvailable("FAL")).rejects.toMatchObject({
      code: "PROVIDER_DISABLED",
      message: PROVIDER_UNAVAILABLE_MESSAGE,
    });
    expect(PROVIDER_UNAVAILABLE_MESSAGE).not.toMatch(/FAL|KIE|maintenance/i);
  });

  it("throws the generic unavailable message when the daily cap is reached", async () => {
    const harness = createHarness(makeConfig({ dailySpendCapMicros: 100n }));
    vi.mocked(harness.reservations.getSpendForProvider).mockResolvedValue(100);

    await expect(harness.service.assertAvailable("FAL")).rejects.toMatchObject({
      code: "PROVIDER_CAP_REACHED",
      message: PROVIDER_UNAVAILABLE_MESSAGE,
    });
  });

  it("audits every admin update", async () => {
    const harness = createHarness(makeConfig());

    const result = await harness.service.update(
      "FAL",
      { enabled: false, dailySpendCapMicros: 2_000, disabledReason: "maintenance" },
      "admin-1",
    );

    expect(result).toMatchObject({
      provider: "FAL",
      enabled: false,
      dailySpendCapMicros: 2_000,
      disabledReason: "maintenance",
      updatedBy: "admin-1",
    });
    expect(harness.auditLogs.log).toHaveBeenCalledWith(
      "admin-1",
      "provider.config.update",
      "ProviderConfig",
      "FAL",
      expect.any(Object),
      expect.objectContaining({ enabled: false, disabledReason: "maintenance" }),
    );
  });

  it("supports circuit-breaker disable with an audit entry and warning log", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const harness = createHarness(makeConfig());

    const result = await harness.service.disable(
      "FAL",
      "circuit breaker opened",
      "system",
    );

    expect(result.enabled).toBe(false);
    expect(result.disabledReason).toBe("circuit breaker opened");
    expect(harness.auditLogs.log).toHaveBeenCalledWith(
      "system",
      "provider.config.disable",
      "ProviderConfig",
      "FAL",
      expect.objectContaining({ enabled: true }),
      expect.objectContaining({ enabled: false }),
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Provider FAL disabled: circuit breaker opened"),
    );
  });

  it("returns only enabled providers and active prices for the picker catalog", async () => {
    const prisma = {
      providerConfig: {
        findMany: vi.fn().mockResolvedValue([
          { provider: "FAL" },
        ]),
      },
      modelPrice: {
        findMany: vi.fn().mockResolvedValue([
          {
            modelId: "model-1",
            pricingType: "PER_SECOND",
            pricePerUnitMicros: 400,
            audio: true,
            resolution: null,
            effectiveTo: null,
          },
        ]),
      },
    } as unknown as PrismaService;
    const service = new ProviderConfigService(
      prisma,
      {} as ProviderSpendReservationsService,
      {} as AuditLogsService,
    );

    await expect(service.getCatalog()).resolves.toEqual({
      enabledProviders: ["FAL"],
      prices: [
        expect.objectContaining({
          modelId: "model-1",
          pricePerUnitMicros: 400,
        }),
      ],
    });
  });

  it("lists providers with today's spend", async () => {
    const harness = createHarness(makeConfig());
    vi.mocked(harness.reservations.getSpendForProvider).mockResolvedValue(42);

    await expect(harness.service.list()).resolves.toEqual([
      expect.objectContaining({ provider: "FAL", spentTodayMicros: 42 }),
    ]);
  });
});
