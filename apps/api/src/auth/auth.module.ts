// src/auth/auth.module.ts
import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { RemoteTokenVerifier } from "./remote-token-verifier.js";
import { AuthService } from "./auth.service.js";
import { AuthGuard } from "./auth.guard.js";
import { RolesGuard } from "./roles.guard.js";
import { PermissionsGuard } from "./permissions.guard.js";

@Module({
  imports: [PrismaModule],
  providers: [
    RemoteTokenVerifier,
    {
      provide: "TokenVerifier",
      useClass: RemoteTokenVerifier,
    },
    AuthService,
    AuthGuard,
    RolesGuard,
    PermissionsGuard
  ],
  exports: [AuthService, AuthGuard, RolesGuard, PermissionsGuard],
})
export class AuthModule {}
