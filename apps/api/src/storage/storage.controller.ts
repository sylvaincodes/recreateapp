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
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import {
  completeUploadSchema,
  presignUploadSchema,
  referenceImagePresignSchema,
} from "./storage.schemas.js";
import { StorageService } from "./storage.service.js";

@Controller("admin/uploads")
@UseGuards(AuthGuard, EmailVerifiedGuard, PermissionsGuard)
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post("presign")
  @Permissions("templates:create")
  presign(
    @Body() body: unknown,
    @Req() req: { profile: { id: string } },
  ) {
    const parsed = presignUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.storage.presign(parsed.data, req.profile.id);
  }

  @Post("complete")
  @Permissions("templates:create")
  complete(
    @Body() body: unknown,
    @Req() req: { profile: { id: string } },
  ) {
    const parsed = completeUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.storage.complete(parsed.data, req.profile.id);
  }
}

@Controller("uploads")
@UseGuards(AuthGuard, EmailVerifiedGuard)
export class ReferenceImageUploadController {
  constructor(private readonly storage: StorageService) {}

  @Post("presign")
  presign(
    @Body() body: unknown,
    @Req() req: { profile: { id: string } },
  ) {
    const parsed = referenceImagePresignSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.storage.presignReferenceImage(
      parsed.data,
      req.profile.id,
    );
  }

  @Post("complete")
  complete(
    @Body() body: unknown,
    @Req() req: { profile: { id: string } },
  ) {
    const parsed = completeUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.storage.complete(parsed.data, req.profile.id);
  }
}
