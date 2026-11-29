import { VideoProviderError } from "./provider-error.js";
import { isProviderKey, type ProviderKey } from "./provider-key.js";
import type { VideoProvider } from "./types.js";

export interface VideoProviderRegistryOptions {
  disabledProviderKeys?: Iterable<ProviderKey>;
}

export class VideoProviderRegistry {
  private readonly providers = new Map<ProviderKey, VideoProvider>();
  private readonly disabledProviderKeys: Set<ProviderKey>;

  constructor(
    providers: Iterable<VideoProvider> = [],
    options: VideoProviderRegistryOptions = {},
  ) {
    this.disabledProviderKeys = new Set(options.disabledProviderKeys ?? []);
    for (const provider of providers) {
      this.register(provider);
    }
  }

  register(provider: VideoProvider): void {
    this.providers.set(provider.key, provider);
  }

  has(key: unknown): boolean {
    return isProviderKey(key) && this.providers.has(key);
  }

  resolve(key: unknown): VideoProvider {
    if (!isProviderKey(key)) {
      throw new VideoProviderError("UNKNOWN_PROVIDER");
    }
    if (this.disabledProviderKeys.has(key)) {
      throw new VideoProviderError("PROVIDER_DISABLED", undefined, key);
    }
    const provider = this.providers.get(key);
    if (!provider) {
      throw new VideoProviderError("PROVIDER_NOT_REGISTERED", undefined, key);
    }
    return provider;
  }
}

export function createVideoProviderRegistry(
  providers: Iterable<VideoProvider> = [],
  options?: VideoProviderRegistryOptions,
): VideoProviderRegistry {
  return new VideoProviderRegistry(providers, options);
}
