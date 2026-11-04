import {
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  createHash,
  timingSafeEqual as nodeTimingSafeEqual,
} from "node:crypto";
import {
  importJWK,
  verify as joseVerify,
} from "jose";

const FAL_JWKS_URL = "https://rest.fal.ai/.well-known/jwks.json";
const TIMESTAMP_TOLERANCE_MS = 300 * 1000;
const JWKS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface FalWebhookHeaders {
  "x-fal-webhook-request-id"?: string;
  "x-fal-webhook-user-id"?: string;
  "x-fal-webhook-timestamp"?: string;
  "x-fal-webhook-signature"?: string;
}

let cachedJwk: JsonWebKey | null = null;
let jwkFetchedAt: number | null = null;

async function fetchJwk(): Promise<JsonWebKey> {
  const now = Date.now();
  if (cachedJwk && jwkFetchedAt && now - jwkFetchedAt < JWKS_CACHE_TTL_MS) {
    return cachedJwk;
  }

  const response = await fetch(FAL_JWKS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch fal.ai JWKS: ${response.status}`);
  }

  const jwks = await response.json();
  const keys: JsonWebKey[] = jwks.keys ?? [];
  if (keys.length === 0) {
    throw new Error("No keys in fal.ai JWKS");
  }

  // Use the first Ed25519 key
  const ed25519Key = keys.find((k) => k.kty === "OKP" && k.crv === "Ed25519");
  const key = ed25519Key ?? keys[0];

  cachedJwk = key;
  jwkFetchedAt = now;
  return key;
}

function decodeSignature(signature: string): Buffer {
  // Try base64 first, then hex
  try {
    return Buffer.from(signature, "base64");
  } catch {
    return Buffer.from(signature, "hex");
  }
}

@Injectable()
export class FALVerificationService {
  private readonly logger = new Logger(FALVerificationService.name);

  constructor(private readonly config: ConfigService) {}

  async verify(
    signature: string | undefined,
    body: Buffer | string,
    headers: Record<string, string | undefined>,
  ): Promise<boolean> {
    if (!signature) {
      this.logger.warn("Missing FAL signature header");
      throw new UnauthorizedException("Missing FAL signature");
    }

    const falKey = this.config.get<string>("FAL_KEY");
    if (!falKey) {
      this.logger.error("FAL_KEY not configured");
      throw new UnauthorizedException("FAL not configured");
    }

    const requestId = headers["x-fal-webhook-request-id"];
    const userId = headers["x-fal-webhook-user-id"];
    const timestampStr = headers["x-fal-webhook-timestamp"];

    if (!requestId || !userId || !timestampStr) {
      this.logger.warn("Missing required FAL webhook headers");
      throw new UnauthorizedException("Missing required webhook headers");
    }

    // Timestamp check: ±300s
    const timestamp = parseInt(timestampStr, 10);
    if (isNaN(timestamp)) {
      throw new UnauthorizedException("Invalid timestamp");
    }
    const now = Date.now();
    if (Math.abs(now - timestamp) > TIMESTAMP_TOLERANCE_MS) {
      this.logger.warn("FAL webhook timestamp out of tolerance");
      throw new UnauthorizedException("Timestamp out of tolerance");
    }

    // Raw body SHA-256
    const bodyBytes =
      typeof body === "string" ? Buffer.from(body, "utf8") : body;
    const bodyHash = createHash("sha256").update(bodyBytes).digest("hex");

    // Construct the signed message per fal.ai specification
    const message = `${requestId}\n${userId}\n${timestamp}\n${bodyHash}`;
    const messageBytes = Buffer.from(message, "utf8");

    // Fetch JWKS and verify ED25519 signature
    let jwk: JsonWebKey;
    try {
      jwk = await fetchJwk();
    } catch (error) {
      this.logger.error(
        `Failed to fetch fal.ai JWKS: ${(error as Error).message}`,
      );
      throw new UnauthorizedException("Verification key unavailable");
    }

    let publicKey: CryptoKey;
    try {
      publicKey = await importJWK(jwk, "Ed25519");
    } catch (error) {
      this.logger.error(
        `Failed to import fal.ai JWK: ${(error as Error).message}`,
      );
      throw new UnauthorizedException("Invalid verification key");
    }

    let signatureBuffer: Buffer;
    try {
      signatureBuffer = decodeSignature(signature);
    } catch {
      throw new UnauthorizedException("Invalid signature encoding");
    }

    try {
      const isValid = await joseVerify(
        signatureBuffer,
        messageBytes,
        publicKey,
      );
      if (!isValid) {
        this.logger.warn("FAL webhook ED25519 signature verification failed");
        throw new UnauthorizedException("Invalid signature");
      }
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.warn(
        `FAL webhook signature verification error: ${(error as Error).message}`,
      );
      throw new UnauthorizedException("Invalid signature");
    }
  }
}
