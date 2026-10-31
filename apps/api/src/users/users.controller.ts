// src/users/users.controller.ts
import {
  Controller,
  Get,
  Request,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { UsersService } from "./users.service.js";

@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get("me")
  @UseGuards(AuthGuard)
  async me(@Request() req: any) {
    const profile = await this.usersService.getProfile(req["profile"].authUserId);
    return {
      id: profile.id,
      email: profile.email,
      role: profile.role,
      status: profile.status,
    };
  }
}
