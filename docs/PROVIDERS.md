# AI Providers

This document explains how Recreate talks to AI video providers. The current provider keys
are `FAL` and `KIE`.

## Overview

Provider calls go through the shared video provider registry in
`packages/shared/src/video/providers`. The API registers adapters in
`apps/api/src/video-providers/video-providers.module.ts`; the worker uses the same shared
adapters for the durable path.

| Provider key | Adapter | Credential | Main operations |
| --- | --- | --- | --- |
| `FAL` | `FalVideoAdapter` | `FAL_KEY` | fal queue submit/status/result; optional fal webhook |
| `KIE` | `KieVideoAdapter` | `KIE_KEY` | KIE `createTask` submit, `recordInfo` polling |

Use the enum values exactly as written: `FAL` and `KIE`. Do not add aliases such as `BOTH`
for billing or provider fields.

## Configuration

### API (`apps/api/.env`)

```dotenv
FAL_KEY=replace-with-fal-key
KIE_KEY=replace-with-kie-key
```

Both variables are optional at boot, but a provider is unusable when its model is enabled
and its key is missing. `KIE_KEY` is sent as an HTTP Bearer token. It is read from the
environment and is **never stored in `ProviderConfig`** or any other database row.

### Worker (`apps/worker/.env`)

The worker needs the same provider keys when it owns generation processing:

```dotenv
FAL_KEY=replace-with-fal-key
KIE_KEY=replace-with-kie-key
```

Use real values only in local `.env` files that are excluded from version control. Use
placeholders in documentation and example files. See [ENVIRONMENT.md](./ENVIRONMENT.md).

## Model registry

A `Model` record selects the adapter through `providerKey` and the provider endpoint through
`modelId`. Model capabilities control how prompt text, images, source video, duration,
resolution, and aspect ratio are converted into the provider payload.

```bash
# Base model registry
pnpm --filter @repo/api prisma:seed

# KIE video-to-video models and prices
pnpm --filter @repo/api prisma:seed:kie-v2v
```

Seeded model prices are verified manually before a model is used for paid generation. Do not
assume that two providers, or two models from the same provider, share a rate. See
[AI-MONETZATION.md](./AI-MONETZATION.md).

## KIE request lifecycle

`KieVideoAdapter` uses:

1. `POST https://api.kie.ai/api/v1/jobs/createTask` to submit.
2. `GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId=...` to poll.
3. `resultUrls` from `data.resultJson` or `data.response` for the completed output URL.

Request timeouts are 30 seconds for submit and 15 seconds for poll. KIE does not currently
use a webhook receiver in this repository; polling is the supported completion path.

Provider status mapping:

| KIE state | Internal status |
| --- | --- |
| `success` | `COMPLETED` |
| `fail` | `FAILED` |
| anything else | `PROCESSING` |

HTTP 401/402/404 map to `PROVIDER_MISCONFIGURED`, 408/504 to `PROVIDER_TIMEOUT`, 429/433
to `PROVIDER_RATE_LIMITED`, and other failures to `PROVIDER_JOB_FAILED`.

## Verified KIE model families

Verify rates and limits against official documentation before changing a price or a limit.
These links were used for the current configuration:

| Model family | Documentation |
| --- | --- |
| Seedance 2 / 2 Fast | <https://kie.ai/seedance-2-0> |
| Seedance 2 Mini | <https://kie.ai/seedance-2-0-mini> |
| Seedance 2.5 | <https://kie.ai/seedance-2-5> |
| Seedance 2.5 Flash | <https://kie.ai/seedance-2-5-flash> |
| Gemini Omni 1.2 Flash | <https://kie.ai/gemini-omni-1-2-flash> and <https://docs.kie.ai/market/google/gemini-omni-flash-1-2> |

For reference-video duration rules and which side of the generation is billed, see
[REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md).

## Errors, logs, and secrets

- User-facing provider errors are generic. They must not expose provider names, raw provider
  text, keys, prompts, or URLs.
- Internal diagnostics may include sanitized provider codes and field names.
- Logs redact API keys, Bearer tokens, prompts, signed URLs, query secrets, data URIs, and raw
  URL values.
- Non-JSON provider error bodies are converted into typed provider errors; they are never
  returned verbatim to users.
- Rotate any provider key that has appeared in a committed file or shared document.

## Checklist

- [ ] The intended provider key is set in every app that processes generations.
- [ ] `Model.providerKey` matches an enabled adapter.
- [ ] `Model.modelId` matches the provider's documented endpoint.
- [ ] Active `ModelPrice` records exist for the model and variant.
- [ ] Reference-video limits are configured only from verified documentation.
- [ ] No real credentials appear in docs, examples, logs, or API responses.

## Related documents

- [GETTING_STARTED.md](./GETTING_STARTED.md)
- [ENVIRONMENT.md](./ENVIRONMENT.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [AI-MONETZATION.md](./AI-MONETZATION.md)
- [REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md)
