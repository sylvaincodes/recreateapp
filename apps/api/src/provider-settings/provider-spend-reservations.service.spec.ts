import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderKey } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service.js";
import {
  ProviderSpendReservationsService,
  utcDayStart,
} from "./provider-spend-reservations.service.js";

type StoredReservation = {
  generationId: string;
  provider: ProviderKey;
  reservedMicros: bigint;
  settledMicros: bigint | null;
  state: "RESERVED" | "SETTLED" | "RELEASED";
  createdAt: Date;
};

type LockCall = { sql: string; values: unknown[] };

function createHarness({ capMicros }: { capMicros: number }) {
  const reservations: StoredReservation[] = [];
  const lockCalls: LockCall[] = [];

  const rawQuery = vi.fn(
    async (_strings: TemplateStringsArray, provider: ProviderKey, since: Date) => {
      const spend = reservations
        .filter(
          (row) =>
            row.provider === provider &&
            row.state !== "RELEASED" &&
            row.createdAt >= since,
        )
        .reduce(
          (total, row) => total + Number(row.settledMicros ?? row.reservedMicros),
          0,
        );
      return [{ spend: BigInt(spend) }];
    },
  );

  const executeRaw = vi.fn(
    async (strings: TemplateStringsArray, ...values: unknown[]) => {
      lockCalls.push({ sql: strings.join("?"), values });
      return 1;
    },
  );

  const tx = {
    providerSpendReservation: {
      findUnique: vi.fn(async ({ where }: { where: { generationId: string } }) =>
        reservations.find((row) => row.generationId === where.generationId) ?? null,
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<StoredReservation, "settledMicros" | "createdAt">;
        }) => {
          const row: StoredReservation = {
            ...data,
            settledMicros: null,
            createdAt: new Date(),
          };
          reservations.push(row);
          return row;
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { generationId: string; state: StoredReservation["state"] };
          data: Partial<StoredReservation>;
        }) => {
          let count = 0;
          for (const row of reservations) {
            if (
              row.generationId === where.generationId &&
              row.state === where.state
            ) {
              Object.assign(row, data);
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
    providerConfig: {
      findUnique: vi.fn(async () => ({
        provider: "FAL" as ProviderKey,
        enabled: true,
        dailySpendCapMicros: BigInt(capMicros),
        disabledReason: null,
        disabledAt: null,
        updatedBy: null,
        updatedAt: new Date(),
      })),
    },
    $executeRaw: executeRaw,
    $queryRaw: rawQuery,
  };

  let tail: Promise<unknown> = Promise.resolve();
  const prisma = {
    $transaction: <T>(callback: (client: typeof tx) => Promise<T>): Promise<T> => {
      const run = tail.then(() => callback(tx));
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
    $queryRaw: rawQuery,
    providerSpendReservation: tx.providerSpendReservation,
  } as unknown as PrismaService;

  return {
    service: new ProviderSpendReservationsService(prisma),
    reservations,
    lockCalls,
    rawQuery,
    tx,
  };
}

describe("ProviderSpendReservationsService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("uses a UTC-day advisory lock and allows exactly one concurrent cap-passing reservation", async () => {
    const harness = createHarness({ capMicros: 100 });

    const results = await Promise.all([
      harness.service.reserve("gen-1", "FAL", 60),
      harness.service.reserve("gen-2", "FAL", 60),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(harness.reservations).toHaveLength(1);
    expect(harness.lockCalls).toHaveLength(2);
    expect(harness.lockCalls[0]?.sql).toContain("pg_advisory_xact_lock");
    expect(harness.lockCalls[0]?.values[0]).toContain("FAL:");
  });

  it("is idempotent when the same generation reserves twice", async () => {
    const harness = createHarness({ capMicros: 1_000 });

    await expect(
      harness.service.reserve("gen-1", "FAL", 200),
    ).resolves.toBe(true);
    await expect(
      harness.service.reserve("gen-1", "FAL", 900),
    ).resolves.toBe(true);

    expect(harness.reservations).toHaveLength(1);
    expect(harness.reservations[0]?.reservedMicros).toBe(200n);
  });

  it("settles once with the actual cost and stays idempotent", async () => {
    const harness = createHarness({ capMicros: 1_000 });
    await harness.service.reserve("gen-1", "FAL", 200);

    await harness.service.settle("gen-1", 150);
    await harness.service.settle("gen-1", 999);

    expect(harness.reservations[0]).toMatchObject({
      state: "SETTLED",
      settledMicros: 150n,
    });
    expect(await harness.service.getSpendForProvider("FAL")).toBe(150);
  });

  it("releases once and excludes released rows from daily spend", async () => {
    const harness = createHarness({ capMicros: 1_000 });
    await harness.service.reserve("gen-1", "FAL", 200);

    await harness.service.release("gen-1");
    await harness.service.release("gen-1");

    expect(harness.reservations[0]?.state).toBe("RELEASED");
    expect(await harness.service.getSpendForProvider("FAL")).toBe(0);
  });

  it("defines the UTC day boundary explicitly", () => {
    expect(utcDayStart(new Date("2026-11-29T23:59:59.000Z")).toISOString()).toBe(
      "2026-11-29T00:00:00.000Z",
    );
  });
});
