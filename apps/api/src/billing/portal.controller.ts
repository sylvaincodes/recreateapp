import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Logger,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { BillingProviderRegistryService } from "./billing-provider.registry.service.js";
import { z } from "zod";

const createPortalSessionRequestSchema = z.object({
  returnUrl: z.string().url().optional(),
});

type CreatePortalSessionRequest = z.infer<typeof createPortalSessionRequestSchema>;

@Controller("billing/portal")
@UseGuards(AuthGuard)
export class PortalController {
  private readonly logger = new Logger(PortalController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billingProviderRegistry: BillingProviderRegistryService,
  ) {}

  @Post()
  async createPortalSession(
    @Req()
    req: {
      profile: { id: string; status?: string };
      emailVerified?: boolean;
    },
    @Body(new ZodValidationPipe(createPortalSessionRequestSchema)) dto: CreatePortalSessionRequest,
  ) {
    const userId = req.profile.id;
    const emailVerified = req.emailVerified;
    const status = req.profile.status;

    // Require verified email
    if (emailVerified !== true) {
      throw new ForbiddenException("Email verification required");
    }

    // Require active account
    if (status !== "ACTIVE") {
      throw new ForbiddenException("Account is not active");
    }

    // Find existing customer
    const customer = await this.prisma.customer.findUnique({
      where: { userId },
    });

    if (!customer) {
      throw new BadRequestException("No Stripe customer found");
    }

    // Build return URL server-side
    const webOrigin = process.env.WEB_ORIGIN;
    if (!webOrigin) {
      throw new BadRequestException("Web origin not configured");
    }

    const returnUrl = dto.returnUrl || `${webOrigin}/dashboard/credits`;

    const billingProvider = this.billingProviderRegistry.getProvider("STRIPE");

    const result = await billingProvider.createPortalSession({
      customerId: customer.externalCustomerId,
      returnUrl,
    });

    return {
      portalUrl: result.portalUrl,
    };
  }
}
