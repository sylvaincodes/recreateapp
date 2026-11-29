import { Injectable } from "@nestjs/common";
import type { ProviderKey } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";

type ReservationClient = {
  providerSpendReservation: {
    updateMany: (args: unknown) => Promise<unknown>;
  };
};

@Injectable()
export class ProviderSpendService {
  constructor(private readonly prisma: PrismaService) {}

  async assertEnabled(provider: ProviderKey): Promise<boolean> {
    const config = await this.prisma.providerConfig.findUnique({
      where: { provider },
    });
    return config?.enabled === true;
  }

  async settle(
    generationId: string,
    actualMicros: number,
    client: ReservationClient = this.prisma,
  ): Promise<void> {
    await client.providerSpendReservation.updateMany({
      where: { generationId, state: "RESERVED" },
      data: {
        settledMicros: BigInt(Math.max(0, Math.round(actualMicros))),
        state: "SETTLED",
        settledAt: new Date(),
      },
    });
  }

  async release(
    generationId: string,
    client: ReservationClient = this.prisma,
  ): Promise<void> {
    await client.providerSpendReservation.updateMany({
      where: { generationId, state: "RESERVED" },
      data: {
        state: "RELEASED",
        releasedAt: new Date(),
      },
    });
  }
}
