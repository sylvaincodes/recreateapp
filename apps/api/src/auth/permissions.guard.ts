import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PERMISSIONS_KEY, Permissions } from "./permissions.decorator.js";
export { Permissions };
import { hasAllPermissions, Permission, Role } from "@repo/shared";

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const profile = request.profile;

    if (!profile) {
      this.logger.warn("PermissionsGuard invoked without authenticated profile");
      throw new ForbiddenException("Authentication required");
    }

    const role: string = profile.role;

    if (!hasAllPermissions(role as Role, requiredPermissions)) {
      this.logger.warn(
        `Profile ${profile.id} has role ${role}, required permissions: ${requiredPermissions.join(", ")}`,
      );

      throw new ForbiddenException("Insufficient permissions");
    }

    return true;
  }
}

