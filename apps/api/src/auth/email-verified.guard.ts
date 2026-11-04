import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  ForbiddenException,
} from "@nestjs/common";

@Injectable()
export class EmailVerifiedGuard implements CanActivate {
  private readonly logger = new Logger(EmailVerifiedGuard.name);

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const emailVerified = request["emailVerified"];

    if (emailVerified !== true) {
      this.logger.warn(
        `Email not verified for profile ${request["profile"]?.id}`,
      );
      throw new ForbiddenException("Email verification required");
    }

    return true;
  }
}
