import { describe, expect, it, beforeEach, vi } from "vitest";
import { ForbiddenException } from "@nestjs/common";
import { PermissionsGuard } from "./permissions.guard.js";
import { Role } from "@repo/shared";

describe("PermissionsGuard", () => {
  let guard: PermissionsGuard;
  let mockReflector: any;

  function makeContext(profile: any, requiredPermissions: string[] | undefined) {
    const request: any = { profile };
    vi.mocked(mockReflector.getAllAndOverride).mockReturnValue(requiredPermissions);
    return {
      request,
      context: {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => request,
        }),
      } as any,
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    mockReflector = {
      getAllAndOverride: vi.fn(),
    };
    guard = new PermissionsGuard(mockReflector);
  });

  it("passes when no permissions are required", () => {
    const { context } = makeContext({ role: Role.USER }, undefined);
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("passes when user has required permissions (ADMIN)", () => {
    const { context } = makeContext(
      { role: Role.ADMIN },
      ["templates:read", "users:manage_roles"],
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("passes when user has required permissions (TEMPLATE_EDITOR)", () => {
    const { context } = makeContext(
      { role: Role.TEMPLATE_EDITOR },
      ["templates:create", "templates:publish", "templates:unpublish"],
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("passes when TEMPLATE_EDITOR has templates:unpublish", () => {
    const { context } = makeContext(
      { role: Role.TEMPLATE_EDITOR },
      ["templates:unpublish"],
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("throws 403 when MODERATOR tries to unpublish templates", () => {
    const { context } = makeContext(
      { role: Role.MODERATOR },
      ["templates:unpublish"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("throws 403 when SUPPORT tries to unpublish templates", () => {
    const { context } = makeContext(
      { role: Role.SUPPORT },
      ["templates:unpublish"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("passes when TEMPLATE_EDITOR has assets:read", () => {
    const { context } = makeContext(
      { role: Role.TEMPLATE_EDITOR },
      ["assets:read"],
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("throws 403 when USER tries to access assets:read", () => {
    const { context } = makeContext(
      { role: Role.USER },
      ["assets:read"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("passes when MODERATOR has models:read", () => {
    const { context } = makeContext(
      { role: Role.MODERATOR },
      ["models:read"],
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("passes when SUPPORT has categories:read", () => {
    const { context } = makeContext(
      { role: Role.SUPPORT },
      ["categories:read"],
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("throws 403 when user lacks required permissions", () => {
    const { context } = makeContext(
      { role: Role.TEMPLATE_EDITOR },
      ["users:manage_roles"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("throws 403 when MODERATOR tries to access template creation", () => {
    const { context } = makeContext(
      { role: Role.MODERATOR },
      ["templates:create"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("throws 403 when SUPPORT tries to access billing", () => {
    const { context } = makeContext(
      { role: Role.SUPPORT },
      ["billing:manage"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("throws 403 when USER tries to access any admin permission", () => {
    const { context } = makeContext(
      { role: Role.USER },
      ["templates:read"],
    );
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("throws 403 when profile is missing", () => {
    const { context } = makeContext(null, ["templates:read"]);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("uses getAllAndOverride for handler and class level metadata", () => {
    const { context } = makeContext({ role: Role.ADMIN }, ["templates:read"]);
    guard.canActivate(context);
    expect(mockReflector.getAllAndOverride).toHaveBeenCalledWith(
      "permissions",
      [context.getHandler(), context.getClass()],
    );
  });
});
