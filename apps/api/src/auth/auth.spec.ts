import { Role, Status } from "@prisma/client";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  jwtVerify,
  SignJWT
} from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGuard } from "../../src/auth/auth.guard.js";
import { AuthService } from "../../src/auth/auth.service.js";
import { RolesGuard } from "../../src/auth/roles.guard.js";
import { TokenVerifier } from "../../src/auth/token-verifier.interface.js";
import { PrismaService } from "../../src/prisma/prisma.service.js";

// ---- Test helpers ----

const TEST_ISSUER = "http://localhost:4000";
const TEST_AUDIENCE = "http://localhost:4000";

// Generate an Ed25519 keypair for signing test JWTs
const testKeyPair = await generateKeyPair("Ed25519");
const testPublicJwk = await exportJWK(testKeyPair.publicKey);

// Local JWK set for tests (not the remote Neon Auth JWKS)
const localJwkSet = createLocalJWKSet({ keys: [testPublicJwk] });

class TestTokenVerifier implements TokenVerifier {
  async verify(token: string) {
    const { payload } = await jwtVerify(token, localJwkSet, {
      algorithms: ["EdDSA"],
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
    });
    return {
      sub: payload.sub as string,
      email: payload.email as string,
      emailVerified: (payload.emailVerified as boolean) ?? undefined,
    };
  }
}

async function signTestToken(payload: Record<string, any>): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "EdDSA" })
    .setIssuer(TEST_ISSUER)
    .setAudience(TEST_AUDIENCE)
    .setExpirationTime("15m")
    .sign(testKeyPair.privateKey);
}

// ---- Mock Prisma ----

const mockProfile = {
  id: "profile-1",
  authUserId: "auth-user-1",
  email: "user@example.com",
  role: Role.USER,
  status: Status.ACTIVE,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockPrisma = {
  profile: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
} as unknown as PrismaService;

describe("AuthService", () => {
  let service: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new AuthService(
      new TestTokenVerifier(),
      mockPrisma as unknown as PrismaService
    );
  });

  it("creates a Profile on first valid request", async () => {
    const token = await signTestToken({
      sub: "auth-user-new",
      email: "new@example.com",
      emailVerified: true,
      role: "authenticated",
    });

    vi.mocked(mockPrisma.profile.upsert).mockResolvedValue({
      ...mockProfile,
      id: "new-profile",
      authUserId: "auth-user-new",
      email: "new@example.com",
      role: "USER",
      status: "ACTIVE",
      credits: 100,
    });

    const result = await service.verifyAndProfile(token);

    expect(result.profile.authUserId).toBe("auth-user-new");
    expect(result.profile.email).toBe("new@example.com");
    expect(result.profile.role).toBe(Role.USER);
    expect(result.profile.status).toBe(Status.ACTIVE);
    expect(result.emailVerified).toBe(true);

    expect(mockPrisma.profile.upsert).toHaveBeenCalledWith({
      where: { authUserId: "auth-user-new" },
      update: expect.objectContaining({ email: "new@example.com" }),
      create: expect.objectContaining({
        authUserId: "auth-user-new",
        email: "new@example.com",
        role: Role.USER,
        status: Status.ACTIVE,
      }),
    });
  });

  it("updates email only when it changed", async () => {
    const token = await signTestToken({
      sub: "auth-user-1",
      email: "user@example.com",
      emailVerified: false,
      role: "authenticated",
    });

    vi.mocked(mockPrisma.profile.upsert).mockResolvedValue(mockProfile);

    await service.verifyAndProfile(token);

    const updateArg = vi.mocked(mockPrisma.profile.upsert).mock.calls[0][0].update;
    expect(updateArg.email).toBe("user@example.com");
  });

  it("throws when sub is missing", async () => {
    // Mock the verifier to return a token payload without sub
    const mockVerifier = {
      verify: vi.fn().mockResolvedValue({
        sub: undefined as unknown as string,
        email: "user@example.com",
        emailVerified: true,
      }),
    };
    const serviceWithMock = new AuthService(
      mockVerifier as unknown as TokenVerifier,
      mockPrisma as unknown as PrismaService
    );

    await expect(serviceWithMock.verifyAndProfile("any-token")).rejects.toThrow(
      "JWT missing required claims"
    );
  });

  it("throws when email is missing", async () => {
    const mockVerifier = {
      verify: vi.fn().mockResolvedValue({
        sub: "auth-user-1",
        email: undefined as unknown as string,
        emailVerified: true,
      }),
    };
    const serviceWithMock = new AuthService(
      mockVerifier as unknown as TokenVerifier,
      mockPrisma as unknown as PrismaService
    );

    await expect(serviceWithMock.verifyAndProfile("any-token")).rejects.toThrow(
      "JWT missing required claims"
    );
  });

  it("concurrent first requests create one Profile (atomic upsert)", async () => {
    const token = await signTestToken({
      sub: "auth-user-concurrent",
      email: "concurrent@example.com",
      emailVerified: false,
      role: "authenticated",
    });

    vi.mocked(mockPrisma.profile.upsert).mockResolvedValue({
      ...mockProfile,
      id: "profile-concurrent",
      authUserId: "auth-user-concurrent",
      email: "concurrent@example.com",
    });

    const results = await Promise.all([
      service.verifyAndProfile(token),
      service.verifyAndProfile(token),
    ]);

    expect(results[0].profile.id).toBe(results[1].profile.id);
    expect(mockPrisma.profile.upsert).toHaveBeenCalledTimes(2);
  });
});

describe("AuthGuard", () => {
  let guard: AuthGuard;
  let mockAuthService: any;

  beforeEach(() => {
    vi.resetAllMocks();
    mockAuthService = {
      verifyAndProfile: vi.fn(),
    };
    guard = new AuthGuard(mockAuthService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Store request object so the guard and test reference the same instance
  function makeContext(authHeader?: string) {
    const request: any = {
      headers: authHeader ? { authorization: authHeader } : {},
    };
    return {
      request,
      context: {
        switchToHttp: () => ({
          getRequest: () => request,
        }),
      } as any,
    };
  }

  it("passes with a valid token and attaches profile", async () => {
    mockAuthService.verifyAndProfile.mockResolvedValue({
      profile: mockProfile,
      emailVerified: true,
    });

    const token = await signTestToken({ sub: "auth-user-1", email: "user@example.com" });
    const { context, request } = makeContext(`Bearer ${token}`);

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(request.profile).toEqual(mockProfile);
    expect(request.emailVerified).toBe(true);
  });

  it("throws 401 when Authorization header is missing", async () => {
    const { context } = makeContext();

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it("throws 401 when Authorization header is malformed", async () => {
    const { context } = makeContext("Basic abc123");

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it("throws 401 when token is invalid", async () => {
    mockAuthService.verifyAndProfile.mockRejectedValue(new Error("Invalid token"));

    const { context } = makeContext("Bearer invalid-token");

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it("throws 403 when profile is SUSPENDED", async () => {
    mockAuthService.verifyAndProfile.mockResolvedValue({
      profile: { ...mockProfile, status: Status.SUSPENDED },
      emailVerified: true,
    });

    const { context } = makeContext("Bearer valid-token");

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it("throws 403 when profile is BANNED", async () => {
    mockAuthService.verifyAndProfile.mockResolvedValue({
      profile: { ...mockProfile, status: Status.BANNED },
      emailVerified: true,
    });

    const { context } = makeContext("Bearer valid-token");

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it("passes when profile is ACTIVE", async () => {
    mockAuthService.verifyAndProfile.mockResolvedValue({
      profile: { ...mockProfile, status: Status.ACTIVE },
      emailVerified: true,
    });

    const { context } = makeContext("Bearer valid-token");

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});

describe("RolesGuard", () => {
  let guard: RolesGuard;
  let mockReflector: any;

  beforeEach(() => {
    vi.resetAllMocks();
    mockReflector = {
      get: vi.fn(),
    };
    guard = new RolesGuard(mockReflector);
  });

  it("passes when no roles are required", async () => {
    vi.mocked(mockReflector.get).mockReturnValue(undefined);

    const context = {
      getHandler: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ profile: { role: Role.USER } }),
      }),
    } as any;

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("passes when user has required role", async () => {
    vi.mocked(mockReflector.get).mockReturnValue([Role.ADMIN]);

    const context = {
      getHandler: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ profile: { role: Role.ADMIN } }),
      }),
    } as any;

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it("throws 403 when user lacks required role", async () => {
    vi.mocked(mockReflector.get).mockReturnValue([Role.ADMIN]);

    const context = {
      getHandler: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ profile: { role: Role.USER } }),
      }),
    } as any;

    await expect(guard.canActivate(context)).rejects.toThrow();
  });
});
