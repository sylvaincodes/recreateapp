# Recreate — AI Generation Cost & Monetization System

This document describes the pricing, credit monetization, and billing architecture of the Recreate AI video generation platform. It covers how provider costs are calculated, how platform markup is applied, how internal credits are derived, how pricing settings are versioned, and how billing data is snapshotted on every generation for auditing.

---

## 1. Overview

The system provides end-to-end cost calculation for AI video generations:

1. **Provider cost** — how much the selected provider (fal.ai or KIE AI) charges for a generation, derived from `ModelPrice` records.
2. **Platform markup** — a configurable percentage applied on top of provider cost (global default + optional per-model overrides).
3. **Customer price** — provider cost plus markup, expressed in micro-USD.
4. **Internal credits** — customer price converted to credits using the platform credit conversion rate (default: 100 credits = $1).
5. **Credit reservation** — before a generation is submitted to the selected provider, the calculated credits are reserved from the user's balance.
6. **Credit reconciliation** — on success, reserved credits are spent; on failure, they are refunded.

All calculations use **integer micro-USD arithmetic** to avoid floating-point errors. No floating-point math is used in any monetary calculation.

---

## 2. Core Data Models

### 2.1 Model
Represents a registered provider endpoint from `FAL` or `KIE` (e.g., Kling O3 Standard Video Edit, Seedance 2.5 Reference to Video). The system does not create, duplicate, rename, or delete models as part of billing. See [PROVIDERS.md](./PROVIDERS.md).

### 2.2 ModelPrice
Versioned, dimensioned provider pricing. Each record stores the cost of **one billing unit** in micro-USD.

| Field | Type | Description |
|-------|------|-------------|
| `pricingType` | `PER_SECOND` \| `PER_VIDEO` \| `PER_MEGAPIXEL` \| `PER_1K_TOKENS` \| `CUSTOM` | What one billing unit represents |
| `billingBasis` | `OUTPUT` \| `INPUT` \| `INPUT_AND_OUTPUT` | Authoritative choice of output, input, or input + output seconds; no `BOTH` alias |
| `resolution` | `string?` | Optional resolution dimension (e.g., `1920x1080`) |
| `audio` | `boolean?` | Optional audio dimension |
| `pricePerUnitMicros` | `int` | Price per billing unit in micro-USD (1 USD = 1,000,000) |
| `pricingConfig` | `json?` | Type-specific configuration (never executed) |
| `variantKey` | `string` | Variant key (e.g., `audio-off`, `audio-on`, `480p`) |
| `effectiveFrom` | `datetime` | When this price becomes active |
| `effectiveTo` | `datetime?` | When this price expires (null = ongoing) |

Prices are append-only: old versions are never modified, only superseded by new effective dates.

### 2.3 PlatformPricingSettings
Versioned platform-wide credit economy configuration.

| Field | Type | Default |
|-------|------|---------|
| `creditsPerUsd` | `int` | 100 |
| `defaultMarkupPercent` | `int` | 30 in schema; current dev setting is 50 |
| `effectiveFrom` | `datetime` | — |
| `effectiveTo` | `datetime?` | — |

**Versioning behavior:** When an admin changes settings, a **new version** is created and the previous version's `effectiveTo` is set to the new version's `effectiveFrom`. This ensures historical generations retain their original pricing configuration.

### 2.4 ModelMarkupOverride
Optional per-model markup override. If configured for a model, it takes precedence over the global `defaultMarkupPercent`.

| Field | Type |
|-------|------|
| `modelId` | `string` (FK → Model) |
| `markupPercent` | `int` |
| `effectiveFrom` | `datetime` |
| `effectiveTo` | `datetime?` |

---

## 3. Pricing Calculation Formulas

All calculations use **precise integer arithmetic** (BigInt internally) to avoid floating-point errors.

### 3.1 Provider Cost

```
billable = billableSecondsForBasis(billingBasis, inputSeconds, outputSeconds)
billableUnits = f(pricingType, billable.billableUnits, resolution, tokenCount)
costMicros = ceil(pricePerUnitMicros × billableUnits)
```

| `billingBasis` | Billable seconds |
|----------------|------------------|
| `OUTPUT` | `outputSeconds` |
| `INPUT` | `inputSeconds` |
| `INPUT_AND_OUTPUT` | `inputSeconds + outputSeconds` |

| Pricing Type | Billable Units |
|--------------|----------------|
| `PER_SECOND` | the selected billable seconds |
| `PER_VIDEO` | `1` (flat per video) |
| `PER_MEGAPIXEL` | `resolution width × height / 1,000,000` |
| `PER_1K_TOKENS` | `tokenCount / 1000` |
| `CUSTOM` | `1` (custom logic via `pricingConfig`) |

`inputSeconds` comes from `TemplateVersion.referenceVideoDurationSec` when the template has
a source video. `outputSeconds` comes from `TemplateVersion.durationSec`.

`pricingConfig.rules` can override the default behavior for verified provider modes:

- `mode: "per_second"` uses `rateMicros` with the selected billable seconds.
- `mode: "separate"` uses `inputRateMicros` and `outputRateMicros`.
- `mode: "fixed"` uses `fixedMicros` or `rateMicros`.
- `when.hasReferenceVideo` selects the rule only when a source video is present.

The earlier `seconds` rule key is normalized for legacy seeded rows. New configs use
`billingBasis` and `mode`. See
[REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md) for verified rules.

Current verified examples:

| Model family | With reference video |
|--------------|----------------------|
| Seedance 2 / 2 Fast / 2 Mini | with-video rate × (input + output) seconds |
| Seedance 2.5 / 2.5 Flash | with-video rate × (input + output) seconds |
| Gemini Omni 1.2 Flash video edit | input-only rate × input duration |

### 3.2 Customer Price (with Markup)

```
customerPriceMicros = ceil(providerCostMicros × (100 + markupPercent) / 100)
```

Markup priority:
1. Model-specific override (`ModelMarkupOverride`) if configured and effective
2. Global default (`PlatformPricingSettings.defaultMarkupPercent`)

### 3.3 Internal Credits

```
credits = ceil(customerPriceMicros × creditsPerUsd / 1,000,000)
```

Where `creditsPerUsd` comes from `PlatformPricingSettings` (default: 100).

### 3.4 Example Calculation

| Item | Value |
|------|-------|
| Provider cost | $4.73 (4,730,000 micros) |
| Markup | 30% |
| Customer price | ceil(4,730,000 × 130 / 100) = 6,149,000 micros = $6.149 |
| Credits (100 = $1) | ceil(6,149,000 × 100 / 1,000,000) = ceil(614.9) = **615 credits** |

This example uses the schema default 30% for illustration. The current dev platform setting
is 50%; the effective setting is snapshotted on every generation.

---

## 4. Pricing Resolution Rules

### 4.1 Effective Pricing Selection

For a given model at a given point in time:

1. Filter `ModelPrice` records where `effectiveFrom <= now`
2. Exclude records where `effectiveTo` is set and `<= now`
3. Match `resolution` if provided on both the request and the price record
4. Match `audio` if provided on both the request and the price record
5. Select the record with the latest `effectiveFrom`

**No silent fallback:** If no matching price record exists, the result is `PRICING_NOT_CONFIGURED`. The system never falls back to a different resolution or audio variant.

### 4.2 FREE vs PAID Templates

| Access Level | Provider Cost Calculated? | Credits Charged to User | Behavior |
|--------------|---------------------------|------------------------|----------|
| `FREE` | Yes | **0** | Provider cost still visible to admin; user pays nothing |
| `PAID` | Yes | Calculated via markup + conversion | Credits reserved before generation; refunded on failure |

A `PAID` template with no pricing configuration cannot be published or used for generation — it returns a clear error rather than silently falling back to zero.

---

## 5. Generation Billing Flow

When a user submits a generation:

1. **Load** the template and its published version
2. **Validate** requested settings against model capabilities AND template-configured allowed settings
3. **Resolve input context** from `sourceVideoField`, `previewAssetId`, and
   `TemplateVersion.referenceVideoDurationSec`, then validate verified reference-video limits
4. **Resolve pricing** using `resolvePricingSnapshot()`:
   - Find applicable `ModelPrice`
   - Choose billable seconds from `billingBasis` or a matching `pricingConfig` rule
   - Apply markup (model-specific > global default)
   - Convert to credits using current platform settings
5. **Snapshot** all pricing data onto the `Generation` record:
   - `providerCostMicros`
   - `customerPriceMicros`
   - `creditsPerUsd`
   - `markupPercent`
   - `pricingSnapshot` JSON (full calculation details including `accessLevel`, matched price ID, variant key, pricing settings version ID)
6. **Reserve credits** (skip if `creditsCharged === 0`, e.g., FREE templates)
7. **Submit to the selected provider** (`FAL` or `KIE`)
8. **On success:** `creditsSpent = creditsReserved`, mark generation `COMPLETED`
9. **On failure:** Refund reserved credits, mark generation `FAILED`

Frontend-sent pricing values are **never trusted**. All pricing is recalculated from authoritative database records.

---

## 6. Pricing Preview Endpoint

`POST /api/v1/admin/templates/pricing-preview`

**Request:**
```json
{
  "modelId": "existing-model-id",
  "accessLevel": "PAID",
  "settings": {
    "duration": 10,
    "referenceVideoDurationSec": 8,
    "hasReferenceVideo": true,
    "resolution": "720p",
    "audio": false,
    "aspectRatio": "9:16"
  }
}
```

**Response (configured):**
```json
{
  "status": "CONFIGURED",
  "pricingType": "PER_SECOND",
  "providerCostMicros": 4730000,
  "providerCostUsd": 4.73,
  "markupPercent": 30,
  "customerPriceUsd": 6.149,
  "creditsPerGeneration": 615,
  "creditConversion": 100,
  "matchedPriceId": "price-xxx",
  "matchedPriceVariantKey": "720p"
}
```

**Response (not configured):**
```json
{
  "status": "PRICING_NOT_CONFIGURED",
  "error": "Pricing is not configured for model ..."
}
```

The preview updates dynamically in the admin UI when model, resolution, output duration,
reference-video duration, audio, or access level changes.

---

## 7. Admin UI

### 7.1 Template Creation/Edit Form

The admin template form (`/admin/templates/new` and `/admin/templates/[id]`):

- **Access level** — FREE or PAID select (retained)
- **Credit tier** — removed from the normal form (deprecated in DB, kept temporarily for backward compatibility)
- **Credit cost override** — removed from normal form (advanced admin-only capability with audit logging)
- **Resolved cost per generation** — read-only display:
  - Provider cost (USD)
  - Customer price (USD) — PAID only
  - Credits per generation — PAID only
  - Credit conversion rate
  - Markup percentage

The resolved cost recalculates automatically when model, resolution, output duration,
reference-video duration, audio, or access level changes.

### 7.2 Model Pricing Management

From the Video Models admin page, admins can:

- Add/edit pricing variants per model
- Select pricing type and billing basis
- Configure resolution and audio dimensions
- Enter prices in USD (converted to micro-USD internally)
- Set effective dates
- View pricing history
- Delete variants (append-only warning)

A warning banner appears for active models without any pricing configuration.

### 7.3 Platform Pricing Settings

Admins can configure:
- Credits per USD (default: 100)
- Default platform markup percentage (schema default: 30%; current dev setting: 50%)

Changes create a new versioned record; previous versions are preserved for historical billing reconstruction.

### 7.4 Model Markup Overrides

Optional per-model markup overrides. If configured, take precedence over the global default markup.

---

## 8. Historical Billing Preservation

Every `Generation` record stores a complete pricing snapshot:

| Column | Purpose |
|--------|---------|
| `providerCostMicros` | Provider cost at generation time |
| `customerPriceMicros` | Customer price at generation time |
| `creditsPerUsd` | Credit conversion rate at generation time |
| `markupPercent` | Markup applied at generation time |
| `pricingSnapshot` | Full JSON calculation details |

**Changes to pricing settings only affect future generations.** Previously reserved or completed generations retain their original pricing. User credit balances are never retroactively adjusted.

---

## 9. Safety Rules

- **No silent fallback to zero:** A PAID template without pricing returns a clear error.
- **No stale pricing:** Only effective pricing records (`effectiveFrom <= now <= effectiveTo`) are used.
- **No ambiguous matches:** If multiple price records match, the latest `effectiveFrom` wins.
- **No arbitrary formula execution:** `pricingConfig` is stored as JSON but never executed.
- **No frontend-trusted pricing:** All pricing is recalculated server-side from database records.
- **No guessed reference-video limits:** Input validation runs only from verified model limits.
- **FREE templates still calculate provider cost:** Visible to admin, but user pays 0 credits.
- **Models without pricing can remain active:** They can be inspected and configured, but cannot be used for PAID generation until pricing is added.

---

## 10. Migration & Deployment

### Migration
`20261103140000_platform_pricing_settings` — Creates:
- `PlatformPricingSettings` table
- `ModelMarkupOverride` table
- Generation snapshot columns (`customerPriceMicros`, `creditsPerUsd`, `markupPercent`, `pricingSnapshot`)

No existing `Model` records are modified. No existing `ModelPrice` data is destroyed.

`20261130120000_add_template_reference_video_duration` adds
`TemplateVersion.referenceVideoDurationSec`. It is the authoritative input duration for
models billed on `INPUT` or `INPUT_AND_OUTPUT`. Legacy `modelParams` values remain a fallback.

### Seeding
**No provider prices are seeded.** The supplied reference prices (Kling O3 Standard/Pro audio variants, Seedance 2.5 resolution variants) are for manual verification only. Admins must configure and activate verified pricing through the ModelsManager UI.

---

## 11. Testing

Test coverage includes:

1. PER_SECOND, PER_VIDEO, PER_MEGAPIXEL, PER_1K_TOKENS pricing
2. Resolution-specific and audio-specific pricing
3. Missing pricing records → `PRICING_NOT_CONFIGURED`
4. Expired pricing records (`effectiveTo` in past)
5. Ambiguous pricing matches (no silent fallback)
6. FREE template: provider cost calculated, user credits = 0
7. PAID template: provider cost → credits conversion
8. 100 credits = $1 conversion
9. Markup application and rounding (30% on $4.73 → $6.149 → 615 credits)
10. Precise integer arithmetic (no floating-point errors)
11. Credit reservation and refund flows
12. Pricing snapshot integrity on Generation records
13. Versioned settings: old generations retain original pricing
14. Frontend price manipulation prevention (all pricing recalculated server-side)
15. `OUTPUT`, `INPUT`, and `INPUT_AND_OUTPUT` billing-basis calculations
16. Reference-video context resolution and legacy `modelParams` fallback
17. Verified Seedance and Gemini reference-video billing rules
18. Reference-video metadata validation before credit reservation

---

## 12. Future Work

- **Actual usage reconciliation:** If fal.ai or KIE provides reliable billing information for specific endpoints, reconcile estimated provider cost against actual usage.
- **Advanced credit cost override:** Reintroduce as a separate admin capability with reason, audit trail, and snapshot visibility.
- **Model-specific markup UI:** Dedicated interface for managing per-model markup overrides.
- **Pricing settings history UI:** Visual timeline of platform pricing changes.
---

## Related documents

- [Plans and pricing](./PLANS_AND_PRICING.md)
- [Billing and credits](./BILLING_AND_CREDITS.md)
- [Generation pipeline](./GENERATION_PIPELINE.md)
- [Providers](./PROVIDERS.md)
- [Reference videos](./REFERENCE_VIDEOS.md)
- [Database](./DATABASE.md)

