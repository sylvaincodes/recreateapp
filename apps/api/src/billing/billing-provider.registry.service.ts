import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { BillingProvider, BillingProviderName } from "./billing-provider.interface.js";
import { StripeBillingProvider } from "./stripe-billing-provider.service.js";

@Injectable()
export class BillingProviderRegistryService {
  private readonly logger = new Logger(BillingProviderRegistryService.name);
  private providers: Map<BillingProviderName, BillingProvider>;

  constructor() {
    this.providers = new Map();
    this.register(new StripeBillingProvider());
  }

  private register(provider: BillingProvider) {
    this.providers.set(provider.provider, provider);
  }

  getProvider(providerName: BillingProviderName): BillingProvider {
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new NotFoundException(
        `Billing provider ${providerName} is not registered`,
      );
    }
    return provider;
  }

  getProviderForSubscription(
    provider: BillingProviderName | undefined | null,
  ): BillingProvider {
    if (!provider) {
      return this.providers.get("STRIPE")!;
    }
    return this.getProvider(provider);
  }
}