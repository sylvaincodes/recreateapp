import { describe, expect, it, beforeEach, vi } from "vitest";
import { SubscriptionsService } from "./subscriptions.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

const mockPrisma = {
  userSubscription: { findFirst: vi.fn() },
} as unknown as PrismaService;

function makeService() {
  return new SubscriptionsService(mockPrisma);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("SubscriptionsService.hasPaidSubscriptionInGoodStanding", () => {
  it("returns true for an active paid subscription within its period", async () => {
    mockPrisma.userSubscription.findFirst.mockResolvedValue({ id: "sub-1" });

    const result = await makeService().hasPaidSubscriptionInGoodStanding("user-1");

    expect(result).toBe(true);
    expect(mockPrisma.userSubscription.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: "user-1",
          plan: { priceCents: { gt: 0 } },
          OR: [
            {
              status: "ACTIVE",
              currentPeriodStart: expect.objectContaining({ lte: expect.any(Date) }),
              currentPeriodEnd: expect.objectContaining({ gt: expect.any(Date) }),
            },
            { status: "PAST_DUE" },
          ],
        }),
      }),
    );
  });

  it("returns true for a past-due paid subscription", async () => {
    mockPrisma.userSubscription.findFirst.mockResolvedValue({ id: "sub-1" });

    expect(await makeService().hasPaidSubscriptionInGoodStanding("user-1")).toBe(true);
  });

  it("returns false for an expired active paid subscription", async () => {
    mockPrisma.userSubscription.findFirst.mockResolvedValue(null);

    expect(await makeService().hasPaidSubscriptionInGoodStanding("user-1")).toBe(false);
  });

  it("returns false for a canceled paid subscription", async () => {
    mockPrisma.userSubscription.findFirst.mockResolvedValue(null);

    expect(await makeService().hasPaidSubscriptionInGoodStanding("user-1")).toBe(false);
  });

  it("returns false for a paused paid subscription", async () => {
    mockPrisma.userSubscription.findFirst.mockResolvedValue(null);

    expect(await makeService().hasPaidSubscriptionInGoodStanding("user-1")).toBe(false);
  });

  it("returns false for an active free plan", async () => {
    mockPrisma.userSubscription.findFirst.mockResolvedValue(null);

    expect(await makeService().hasPaidSubscriptionInGoodStanding("user-1")).toBe(false);
  });
});
