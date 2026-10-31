// src/auth/roles.guard.ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  ForbiddenException,
} from "@nestjs/common";
import { SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

export const Roles = (...roles: string[]) => SetMetadata("roles", roles);

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.get<string[]>("roles", context.getHandler());
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const profile = request["profile"];

    if (!profile) {
      this.logger.warn("RolesGuard invoked without authenticated profile");
      throw new ForbiddenException("Authentication required");
    }

    if (!requiredRoles.includes(profile.role)) {
      this.logger.warn(`Profile ${profile.id} has role ${profile.role}, required: ${requiredRoles.join(", ")}`);
      throw new ForbiddenException("Insufficient role");
    }

    return true;
  }
}
