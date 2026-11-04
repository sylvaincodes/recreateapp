import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { EmailVerifiedGuard } from "../auth/email-verified.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import {
  completeUploadSchema,
  presignUploadSchema,
} from "./storage.schemas.js";
import { StorageService } from "./storage.service.js";

@Controller("admin/uploads")
@UseGuards(AuthGuard, EmailVerifiedGuard, RolesGuard)
@Roles("ADMIN", "TEMPLATE_EDITOR")
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post("presign")
  presign(
    @Body() body: unknown,
    @Req() req: { profile: { authUserId: string } },
  ) {
    const parsed = presignUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.storage.presign(parsed.data, req.profile.authUserId);
  }

  @Post("complete")
  complete(
    @Body() body: unknown,
    @Req() req: { profile: { authUserId: string } },
  ) {
    const parsed = completeUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.storage.complete(parsed.data, req.profile.authUserId);
  }
}
