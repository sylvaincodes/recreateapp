
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

export const ROLES_KEY = "roles";

export const Roles = (...roles: string[]) =>
  SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const profile = request.profile;

    if (!profile) {
      this.logger.warn("RolesGuard invoked without authenticated profile");
      throw new ForbiddenException("Authentication required");
    }

    if (!requiredRoles.includes(profile.role)) {
      this.logger.warn(
        `Profile ${profile.id} has role ${profile.role}, required: ${requiredRoles.join(", ")}`,
      );

      throw new ForbiddenException("Insufficient role");
    }

    return true;
  }
}
