import { Injectable } from "@nestjs/common";
import { ProviderKey } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";

export function utcDayStart(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

type RawClient = {
  $queryRaw: (...args: any[]) => any;
};

@Injectable()
export class ProviderSpendReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  async reserve(
    generationId: string,
    provider: ProviderKey,
    estimatedMicros: number,
  ): Promise<boolean> {
    const day = utcDayStart();

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.providerSpendReservation.findUnique({
        where: { generationId },
      });
      if (existing) return true;

      // Serialize all reservations for this provider and UTC day so two
      // concurrent requests cannot both pass the same cap check.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${provider}:${day.toISOString().slice(0, 10)}`})::bigint)`;

      const afterLock = await tx.providerSpendReservation.findUnique({
        where: { generationId },
      });
      if (afterLock) return true;

      const config = await tx.providerConfig.findUnique({
        where: { provider },
      });
      if (!config?.enabled) return false;

      const spentMicros = await this.sumSpend(
        tx as unknown as RawClient,
        provider,
        day,
      );
      if (spentMicros + Math.max(0, Math.round(estimatedMicros)) > Number(config.dailySpendCapMicros)) {
        return false;
      }

      await tx.providerSpendReservation.create({
        data: {
          generationId,
          provider,
          reservedMicros: BigInt(Math.max(0, Math.round(estimatedMicros))),
          state: "RESERVED",
        },
      });
      return true;
    });
  }

  async settle(generationId: string, actualMicros: number): Promise<void> {
    await this.prisma.providerSpendReservation.updateMany({
      where: { generationId, state: "RESERVED" },
      data: {
        settledMicros: BigInt(Math.max(0, Math.round(actualMicros))),
        state: "SETTLED",
        settledAt: new Date(),
      },
    });
  }

  async release(generationId: string): Promise<void> {
    await this.prisma.providerSpendReservation.updateMany({
      where: { generationId, state: "RESERVED" },
      data: {
        state: "RELEASED",
        releasedAt: new Date(),
      },
    });
  }

  async getSpendForProvider(provider: ProviderKey): Promise<number> {
    return this.sumSpend(
      this.prisma as unknown as RawClient,
      provider,
      utcDayStart(),
    );
  }

  private async sumSpend(
    client: RawClient,
    provider: ProviderKey,
    since: Date,
  ): Promise<number> {
    const rows = (await client.$queryRaw`
      SELECT COALESCE(
        SUM(COALESCE("settledMicros", "reservedMicros")),
        0
      )::bigint AS spend
      FROM "ProviderSpendReservation"
      WHERE "provider"::text = ${provider}
        AND "state"::text <> 'RELEASED'
        AND "createdAt" >= ${since}
    `) as Array<{ spend: bigint | number | null }>;

    return Number(rows[0]?.spend ?? 0);
  }
}
