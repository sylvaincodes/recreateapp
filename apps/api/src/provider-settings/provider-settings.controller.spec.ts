import "reflect-metadata";
import { describe, expect, it, vi } from "vitest";
import { hasPermission, type Role } from "@repo/shared";
import { PERMISSIONS_KEY } from "../auth/permissions.decorator.js";
import type { ProviderConfigService } from "./provider-config.service.js";
import { ProviderCatalogController } from "./provider-catalog.controller.js";
import { ProviderSettingsController } from "./provider-settings.controller.js";

describe("ProviderSettingsController permissions", () => {
  it("requires providers:manage on every settings endpoint", () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        ProviderSettingsController.prototype.list,
      ),
    ).toEqual(["providers:manage"]);
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        ProviderSettingsController.prototype.update,
      ),
    ).toEqual(["providers:manage"]);
  });

  it("grants providers:manage only to ADMIN", () => {
    const roles: Role[] = [
      "ADMIN",
      "TEMPLATE_EDITOR",
      "MODERATOR",
      "SUPPORT",
      "USER",
    ];

    expect(roles.filter((role) => hasPermission(role, "providers:manage"))).toEqual([
      "ADMIN",
    ]);
  });

  it("exposes the read-only catalog to models:read holders", () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        ProviderCatalogController.prototype.getCatalog,
      ),
    ).toEqual(["models:read"]);
    expect(hasPermission("TEMPLATE_EDITOR", "models:read")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "providers:manage")).toBe(false);
  });

  it("passes the authenticated profile id as the audit actor", async () => {
    const configs = {
      update: vi.fn(async () => ({ provider: "FAL" })),
    } as unknown as ProviderConfigService;
    const controller = new ProviderSettingsController(configs);
    const input = {
      enabled: true,
      dailySpendCapMicros: 100,
    };

    await controller.update("FAL", input, { profile: { id: "admin-1" } });

    expect(configs.update).toHaveBeenCalledWith("FAL", input, "admin-1");
  });
});
