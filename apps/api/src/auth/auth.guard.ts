// src/auth/auth.guard.ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { AuthService } from "./auth.service.js";
import { Status } from "@prisma/client";

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      this.logger.warn("Missing or malformed Authorization header");
      throw new UnauthorizedException("Missing or invalid Authorization header");
    }

    const token = authHeader.slice(7);

    let profile: any;
    let emailVerified: boolean | undefined;
    try {
      const result = await this.authService.verifyAndProfile(token);
      profile = result.profile;
      emailVerified = result.emailVerified;
    } catch (error) {
      this.logger.warn(`Token verification failed: ${(error as Error).message}`);
      throw new UnauthorizedException("Invalid or expired token");
    }

    // 403 for suspended or banned profiles
    if (profile.status === Status.SUSPENDED || profile.status === Status.BANNED) {
      this.logger.warn(`Profile ${profile.id} is ${profile.status}`);
      throw new ForbiddenException("Account is suspended or banned");
    }

    request["profile"] = profile;
    request["emailVerified"] = emailVerified;
    return true;
  }
}
