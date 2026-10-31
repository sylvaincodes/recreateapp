import { describe, it, expect } from "vitest";
import {
  generateKeyPair,
  exportJWK,
  jwtVerify,
  createLocalJWKSet,
  SignJWT,
} from "jose";

const TEST_ISSUER = "http://localhost:4000";
const TEST_AUDIENCE = "http://localhost:4000";

const keyPair = await generateKeyPair("Ed25519");
const publicJwk = await exportJWK(keyPair.publicKey);

const localJwkSet = createLocalJWKSet({ keys: [publicJwk] });

async function signToken(
  payload: Record<string, any>,
  overrides: { issuer?: string; audience?: string } = {}
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "EdDSA" })
    .setIssuer(overrides.issuer ?? TEST_ISSUER)
    .setAudience(overrides.audience ?? TEST_AUDIENCE)
    .setExpirationTime("15m")
    .sign(keyPair.privateKey);
}

describe("Token verification edge cases", () => {
  it("rejects wrong algorithm (RS256 instead of EdDSA)", async () => {
    const rsaKeyPair = await generateKeyPair("RS256");
    const wrongToken = await new SignJWT({
      sub: "auth-user-1",
      email: "user@example.com",
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(TEST_ISSUER)
      .setAudience(TEST_AUDIENCE)
      .sign(rsaKeyPair.privateKey);

    await expect(
      jwtVerify(wrongToken, localJwkSet, {
        algorithms: ["EdDSA"],
        issuer: TEST_ISSUER,
        audience: TEST_AUDIENCE,
      })
    ).rejects.toThrow();
  });

  it("rejects wrong audience", async () => {
    const wrongAudToken = await signToken(
      { sub: "auth-user-1", email: "user@example.com" },
      { audience: "http://wrong-audience.com" }
    );

    await expect(
      jwtVerify(wrongAudToken, localJwkSet, {
        algorithms: ["EdDSA"],
        issuer: TEST_ISSUER,
        audience: TEST_AUDIENCE,
      })
    ).rejects.toThrow();
  });

  it("rejects wrong issuer", async () => {
    const wrongIssuerToken = await signToken(
      { sub: "auth-user-1", email: "user@example.com" },
      { issuer: "http://wrong-issuer.com" }
    );

    await expect(
      jwtVerify(wrongIssuerToken, localJwkSet, {
        algorithms: ["EdDSA"],
        issuer: TEST_ISSUER,
        audience: TEST_AUDIENCE,
      })
    ).rejects.toThrow();
  });

  it("accepts valid EdDSA token with correct issuer and audience", async () => {
    const validToken = await signToken({
      sub: "auth-user-1",
      email: "user@example.com",
      emailVerified: true,
    });

    const { payload } = await jwtVerify(validToken, localJwkSet, {
      algorithms: ["EdDSA"],
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
    });

    expect(payload.sub).toBe("auth-user-1");
    expect(payload.email).toBe("user@example.com");
    expect(payload.emailVerified).toBe(true);
  });
});
