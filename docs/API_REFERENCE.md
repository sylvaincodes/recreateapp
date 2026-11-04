# API Reference

The API is a NestJS service with a global prefix of `/api/v1`. Request and response bodies
are JSON. Money is integer cents or micro-USD. Dates are ISO 8601 strings.

## Authentication

- Send `Authorization: Bearer <neon-auth-jwt>` on protected routes.
- `AuthGuard` verifies the JWT against Neon Auth and auto-creates a `Profile`.
- `RolesGuard` enforces role requirements.
- Suspended or banned profiles receive `403`.
- CORS allows only `WEB_ORIGIN` and the `Authorization` and `Content-Type` headers.

Role requirements are shown as `ADMIN`, `EDITOR` (`ADMIN` or `TEMPLATE_EDITOR`), or `USER`
(any authenticated profile).

Paginated list endpoints return `{ "items": [...], "nextCursor": "uuid" | null }`. Pass
`limit` (1-100) and the previous response's `nextCursor` as `cursor` for the next page.
Status filters accept comma-separated values where noted; admin generation filters also
accept `ACTIVE` and `FAILED` aliases.

## Health and utility

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | Public | Returns `{ "status": "ok" }` |
| GET | `/api/v1/hello` | Public | Scaffold hello endpoint |

## Current user

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/users/me` | USER | Returns `id`, `email`, `role`, `status` for the profile |

## Public templates

All three routes require authentication.

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/templates` | USER | List published templates; query `search`, `categoryId`, `limit`, `cursor` |
| GET | `/api/v1/templates/categories` | USER | List categories that contain published templates |
| GET | `/api/v1/templates/:slug` | USER | Get a published template by slug |

## Generations

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | `/api/v1/generations` | USER | Create a generation and reserve credits |
| GET | `/api/v1/generations` | USER | List current user's generations; query `status`, `limit`, `cursor` |
| GET | `/api/v1/generations/summary` | USER | Return `total`, `completed`, `active`, `failed`, and `creditsUsed` |
| GET | `/api/v1/generations/:id` | USER | Get one generation owned by the caller |
| GET | `/api/v1/admin/generations` | ADMIN | List all generations; query `status`, `limit`, `cursor` |

Create request:

```json
{
  "templateId": "uuid",
  "inputValues": {
    "subject": "a lighthouse at dusk"
  }
}
```

`inputValues` is validated against the published template version's inputs. The API resolves
pricing, reserves credits, creates a `QUEUED` generation, and queues processing.

> `idempotencyKey` is accepted by the service but is not part of the current request schema,
> so clients cannot reliably use it through the HTTP API yet.

## Credits

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/credits/balance` | USER | Current balance |
| POST | `/api/v1/credits/purchase` | USER | Adds credits directly; no payment is taken |
| GET | `/api/v1/credits/ledger` | USER | Ledger entries; optional `limit` (default 50) |
| POST | `/api/v1/admin/credits/adjust` | ADMIN | Manual adjustment with reason |

> Current gap: these routes pass `profile.authUserId` to services that expect the internal
> `Profile.id`. Expect `404 Profile ... not found` until fixed. Do not treat
> `POST /credits/purchase` as a real payment endpoint.

## Subscriptions

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/subscription-plans` | ADMIN | List all plans |
| GET | `/api/v1/admin/subscription-plans/:id` | ADMIN | Get a plan |
| POST | `/api/v1/admin/subscription-plans` | ADMIN | Create a plan |
| PUT | `/api/v1/admin/subscription-plans/:id` | ADMIN | Update a plan |
| GET | `/api/v1/user/subscription` | USER | Get the user's latest subscription |
| POST | `/api/v1/user/subscription/grant-monthly` | USER | Grant the current period's credits |

Create/update plan fields: `name`, `displayName`, `description`, `priceCents`, `interval`
(`MONTH`, `YEAR`, `NONE`), `intervalCount`, `creditsPerMonth`, `features`, `isActive`,
`isPublic`, `sortOrder`.

> Current gap: the user routes read `req.user.id`, but the auth guard sets `req.profile`.
> They fail until the controllers use `req.profile.id`.

## Credit packs

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/credit-packs` | ADMIN | List all packs |
| GET | `/api/v1/admin/credit-packs/:id` | ADMIN | Get a pack |
| POST | `/api/v1/admin/credit-packs` | ADMIN | Create a pack |
| PUT | `/api/v1/admin/credit-packs/:id` | ADMIN | Update a pack |
| GET | `/api/v1/user/credit-packs` | USER | List active packs |
| POST | `/api/v1/user/credit-packs/:packId/purchase` | USER | Grant pack credits directly |

There is no delete route. Deactivate packs with `isActive: false`.

> Current gaps: user routes read `req.user.id`; purchase does not create or verify a Stripe
> payment.

## Models

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/models` | ADMIN | List models; optional `status`, `mode` filters |
| GET | `/api/v1/admin/models/:id` | ADMIN | Get a model |
| POST | `/api/v1/admin/models` | ADMIN | Create a model |
| PUT | `/api/v1/admin/models/:id` | ADMIN | Update a model |
| DELETE | `/api/v1/admin/models/:id` | ADMIN | Delete a model |

## Model prices

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/prices` | ADMIN | List price rows |
| GET | `/api/v1/admin/prices/:id` | ADMIN | Get a price row |
| POST | `/api/v1/admin/prices` | ADMIN | Create an append-only price row |
| PUT | `/api/v1/admin/prices/:id` | ADMIN | Update a price row |
| DELETE | `/api/v1/admin/prices/:id` | ADMIN | Always returns "append-only" message |

Create price fields:

```json
{
  "modelId": "uuid",
  "pricingType": "PER_SECOND",
  "billingBasis": "OUTPUT",
  "resolution": "1080p",
  "audio": false,
  "pricePerUnitMicros": 120000,
  "variantKey": "default",
  "effectiveFrom": "2026-11-01T00:00:00.000Z",
  "effectiveTo": null,
  "pricingConfig": null
}
```

## Pricing settings

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/pricing-settings/current` | ADMIN | Active settings or `null` |
| GET | `/api/v1/admin/pricing-settings` | ADMIN | All versions |
| POST | `/api/v1/admin/pricing-settings` | ADMIN | Create a new version |
| PUT | `/api/v1/admin/pricing-settings/:id` | ADMIN | Update a version |

Create requires `creditsPerUsd`, `defaultMarkupPercent`, `effectiveFrom`, and `createdBy`
(a `Profile` UUID). The service rejects dates more than five minutes in the past and clamps
small clock skew to now.

## Markup overrides

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/model-markup-overrides` | ADMIN | List overrides |
| GET | `/api/v1/admin/model-markup-overrides/:modelId` | ADMIN | Current override for a model |
| POST | `/api/v1/admin/model-markup-overrides` | ADMIN | Create an override |
| PUT | `/api/v1/admin/model-markup-overrides/:id` | ADMIN | Update an override |
| DELETE | `/api/v1/admin/model-markup-overrides/:id` | ADMIN | Delete an override |

## Templates (admin)

All routes require `ADMIN` or `TEMPLATE_EDITOR`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/admin/templates` | List templates; query `status`, `search`, `categoryId`, `limit`, `cursor`; response includes global `counts` by status |
| GET | `/api/v1/admin/templates/:id` | Get a template with versions |
| POST | `/api/v1/admin/templates` | Create a template and initial version |
| PUT | `/api/v1/admin/templates/:id` | Update a draft template |
| DELETE | `/api/v1/admin/templates/:id` | Delete a draft template |
| POST | `/api/v1/admin/templates/:id/publish` | Publish a version |
| POST | `/api/v1/admin/templates/:id/unpublish` | Unpublish the template |
| POST | `/api/v1/admin/templates/:id/versions` | Clone the published version into a new draft |
| POST | `/api/v1/admin/templates/pricing-preview` | Preview pricing without creating a generation |

Create template fields include `name`, `slug`, `description`, `categoryId`, `modelId`,
`aspectRatio`, `durationSeconds`, `resolution`, `creditTier`, `creditCostOverride`,
`accessLevel`, `promptTemplate`, `negativePrompt`, `previewAssetId`, `posterAssetId`,
`estimatedProviderCostMicros`, `publishImmediately`, and `inputs[]`.

Pricing preview request:

```json
{
  "modelId": "uuid",
  "accessLevel": "PAID",
  "settings": {
    "duration": 5,
    "resolution": "1080p",
    "audio": false,
    "aspectRatio": "16:9"
  }
}
```

## Uploads

All routes require `ADMIN` or `TEMPLATE_EDITOR`.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/admin/uploads/presign` | Create a presigned R2 PUT URL and upload session |
| POST | `/api/v1/admin/uploads/complete` | Verify the object and create an `Asset` |

Presign request fields: `fileName`, `contentType`, `kind` (`source_video`, `preview_video`,
`poster`, `output`), optional `size` up to 250 MB. Complete request: `{ "key": "..." }`.

## Categories, credit tiers, assets, audit logs

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET/POST | `/api/v1/admin/categories` | ADMIN | List/create categories |
| GET/PUT/DELETE | `/api/v1/admin/categories/:id` | ADMIN | Read/update/delete a category |
| GET/POST | `/api/v1/admin/credit-tiers` | ADMIN | List/create credit tiers |
| GET/PUT/DELETE | `/api/v1/admin/credit-tiers/:id` | ADMIN | Read/update/delete a credit tier |
| GET | `/api/v1/admin/assets` | ADMIN | List all assets |
| GET | `/api/v1/admin/assets/:id` | ADMIN | Get an asset |
| GET | `/api/v1/admin/audit-logs` | ADMIN | List audit logs; filters are currently ignored |

## Admin dashboard

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/admin/stats` | Counts and recent activity |
| GET | `/api/v1/admin/accounts` | List accounts |

## Webhooks

### Stripe (API)

`POST /api/v1/webhooks/stripe` - public, verified with `stripe-signature` and
`STRIPE_WEBHOOK_SECRET`. Events are recorded in `BillingWebhookEvent` for idempotency.
Current handlers only log subscription and refund events; they do not persist lifecycle
changes.

### QStash (worker)

`POST /api/v1/webhooks/qstash` - verified with `upstash-signature` and QStash signing keys.
Dispatches `generation.submit`, `generation.poll`, and `generation.finalize` jobs.

### fal.ai (worker)

`POST /api/v1/webhooks/fal` - verified with `fal-signature` and an HMAC derived from
`FAL_KEY`. Advances or fails the generation matching `request_id`.

## Error format

Standard NestJS error body:

```json
{
  "statusCode": 403,
  "message": "Insufficient credits: 40 available, 120 required",
  "error": "Forbidden"
}
```

Validation errors may include `issues` with `path` and `message`. The web client maps these
to form fields when possible.

## Known API gaps

- No public endpoint lists subscription plans or current pricing for the marketing site.
- No checkout or billing portal endpoints.
- No generation cancel endpoint.
- No account update or delete endpoints.
- No admin endpoint for outbox inspection or replay.
- User subscription, credit-pack, and balance routes have identity/context bugs described
  above.
- `GET /admin/audit-logs` ignores its query filters.
- `DELETE /admin/prices/:id` does not delete.

## Related documents

- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [TEMPLATES.md](./TEMPLATES.md)
- [DATABASE.md](./DATABASE.md)
- [SECURITY.md](./SECURITY.md)
