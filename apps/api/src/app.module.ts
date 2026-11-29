// src/app.module.ts
import { Module } from "@nestjs/common";
import { ConfigModule } from "./config/config.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { UsersModule } from "./users/users.module.js";
import { HealthController } from "./health/health.controller.js";
import { TemplatesModule } from "./templates/templates.module.js";
import { ModelsModule } from "./models/models.module.js";
import { PricesModule } from "./prices/prices.module.js";
import { CategoriesModule } from "./categories/categories.module.js";
import { CreditTiersModule } from "./credit-tiers/credit-tiers.module.js";
import { AssetsModule } from "./assets/assets.module.js";
import { AuditLogsModule } from "./audit-logs/audit-logs.module.js";
import { StorageModule } from "./storage/storage.module.js";
import { AdminModule } from "./admin/admin.module.js";
import { CreditsModule } from "./credits/credits.module.js";
import { GenerationsModule } from "./generations/generations.module.js";
import { PricingSettingsModule } from "./pricing-settings/pricing-settings.module.js";
import { MarkupOverridesModule } from "./markup-overrides/markup-overrides.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { SubscriptionsModule } from "./subscriptions/subscriptions.module.js";
import { CreditPacksModule } from "./credit-packs/credit-packs.module.js";
import { StripeWebhookModule } from "./webhooks/stripe/stripe-webhook.module.js";
import { ModerationModule } from "./moderation/moderation.module.js";
import { SupportModule } from "./support/support.module.js";
import { ProviderSettingsModule } from "./provider-settings/provider-settings.module.js";

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    TemplatesModule,
    ModelsModule,
    PricesModule,
    CategoriesModule,
    CreditTiersModule,
    AssetsModule,
    AuditLogsModule,
    StorageModule,
    AdminModule,
    CreditsModule,
    GenerationsModule,
    PricingSettingsModule,
    MarkupOverridesModule,
    BillingModule,
    SubscriptionsModule,
    CreditPacksModule,
    StripeWebhookModule,
    ModerationModule,
    SupportModule,
    ProviderSettingsModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
