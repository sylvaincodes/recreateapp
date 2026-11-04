# Recreate — AI Generation Cost & Monetization System

This document describes the pricing, credit monetization, and billing architecture of the Recreate AI video generation platform. It covers how provider costs are calculated, how platform markup is applied, how internal credits are derived, how pricing settings are versioned, and how billing data is snapshotted on every generation for auditing.

---

## 1. Overview

The system provides end-to-end cost calculation for AI video generations:

1. **Provider cost** — how much FAL (or another provider) charges for a generation, derived from `ModelPrice` records.
2. **Platform markup** — a configurable percentage applied on top of provider cost (global default + optional per-model overrides).
3. **Customer price** — provider cost plus markup, expressed in micro-USD.
4. **Internal credits** — customer price converted to credits using the platform credit conversion rate (default: 100 credits = $1).
5. **Credit reservation** — before a generation is submitted to FAL, the calculated credits are reserved from the user's balance.
6. **Credit reconciliation** — on success, reserved credits are spent; on failure, they are refunded.

All calculations use **integer micro-USD arithmetic** to avoid floating-point errors. No floating-point math is used in any monetary calculation.

---

## 2. Core Data Models

### 2.1 Model
Represents a registered FAL provider endpoint (e.g., Kling O3 Standard Video Edit, Seedance 2.5 Reference to Video). There are 16 existing models; none are created, duplicated, renamed, or deleted by this system.

### 2.2 ModelPrice
Versioned, dimensioned provider pricing. Each record stores the cost of **one billing unit** in micro-USD.

| Field | Type | Description |
|-------|------|-------------|
| `pricingType` | `PER_SECOND` \| `PER_VIDEO` \| `PER_MEGAPIXEL` \| `PER_1K_TOKENS` \| `CUSTOM` | What one billing unit represents |
| `billingBasis` | `OUTPUT` \| `INPUT` \| `INPUT_AND_OUTPUT` | Whether input, output, or both are billed |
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
| `defaultMarkupPercent` | `int` | 30 |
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
billableUnits = f(pricingType, durationSeconds, resolution, tokenCount)
costMicros = ceil(pricePerUnitMicros × billableUnits × billingMultiplier)
```

| Pricing Type | Billable Units |
|--------------|----------------|
| `PER_SECOND` | `durationSeconds` |
| `PER_VIDEO` | `1` (flat per video) |
| `PER_MEGAPIXEL` | `resolution width × height / 1,000,000` |
| `PER_1K_TOKENS` | `tokenCount / 1000` |
| `CUSTOM` | `1` (custom logic via `pricingConfig`) |

`billingMultiplier` is `2` for `INPUT_AND_OUTPUT`, otherwise `1`.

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
3. **Resolve pricing** using `resolvePricingSnapshot()`:
   - Find applicable `ModelPrice`
   - Apply markup (model-specific > global default)
   - Convert to credits using current platform settings
4. **Snapshot** all pricing data onto the `Generation` record:
   - `providerCostMicros`
   - `customerPriceMicros`
   - `creditsPerUsd`
   - `markupPercent`
   - `pricingSnapshot` JSON (full calculation details including `accessLevel`, matched price ID, variant key, pricing settings version ID)
5. **Reserve credits** (skip if `creditsCharged === 0`, e.g., FREE templates)
6. **Submit to FAL**
7. **On success:** `creditsSpent = creditsReserved`, mark generation `COMPLETED`
8. **On failure:** Refund reserved credits, mark generation `FAILED`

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

The preview updates dynamically in the admin UI when model, resolution, duration, audio, or access level changes.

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

The resolved cost recalculates automatically when model, resolution, duration, audio, or access level changes.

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
- Default platform markup percentage (default: 30%)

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

---

## 12. Future Work

- **Actual usage reconciliation:** If FAL provides reliable billing information for specific endpoints, reconcile estimated provider cost against actual usage.
- **Advanced credit cost override:** Reintroduce as a separate admin capability with reason, audit trail, and snapshot visibility.
- **Model-specific markup UI:** Dedicated interface for managing per-model markup overrides.
- **Pricing settings history UI:** Visual timeline of platform pricing changes.
---

## Related documents

- [Plans and pricing](./PLANS_AND_PRICING.md)
- [Billing and credits](./BILLING_AND_CREDITS.md)
- [Generation pipeline](./GENERATION_PIPELINE.md)
- [Database](./DATABASE.md)

