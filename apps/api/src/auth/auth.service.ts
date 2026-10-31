// src/auth/auth.service.ts
import { Inject, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { TokenVerifier } from "./token-verifier.interface.js";
import { Role, Status } from "@prisma/client";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject("TokenVerifier")
    private readonly tokenVerifier: TokenVerifier,
    private readonly prisma: PrismaService,
  ) {}

  async verifyAndProfile(token: string) {
    const { sub, email, emailVerified } = await this.tokenVerifier.verify(token);

    if (!sub || !email) {
      this.logger.warn("JWT missing required claims: sub or email");
      throw new Error("JWT missing required claims");
    }

    this.logger.log(`Verifying token for user: ${sub} (${email})`);

    // Atomic upsert: create Profile on first valid request, update email only if changed.
    // Prisma tracks changed fields and only writes when values differ.
    const profile = await this.prisma.profile.upsert({
      where: { authUserId: sub },
      update: {
        email,
        updatedAt: new Date(),
      },
      create: {
        authUserId: sub,
        email,
        role: Role.USER,
        status: Status.ACTIVE,
      },
    });

    this.logger.log(`Profile ${profile.id} for user ${sub} (${email}) - role: ${profile.role}, status: ${profile.status}`);

    return { profile, emailVerified };
  }
}
