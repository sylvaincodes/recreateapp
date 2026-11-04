# Templates

Templates are the only supported generation entry point. A template is a stable identity
with immutable versions; users always generate against a published version.

## Conceptual model

```text
Template (slug, status, category, featured)
  └── TemplateVersion (immutable snapshot)
        ├── TemplateInput[] (dynamic form fields)
        ├── Model (provider + capabilities)
        ├── promptTemplate + negativePrompt
        ├── aspectRatio, durationSec, resolution
        ├── accessLevel, creditTier, creditCostOverride
        ├── previewAssetId, posterAssetId
        └── estimatedProviderCostMicros
```

## Template statuses

| Status | Meaning |
| --- | --- |
| `DRAFT` | Not visible to users |
| `TESTING` | Internal testing state; no special runtime behavior |
| `PUBLISHED` | Users can list and generate |
| `ARCHIVED` | Retained but not published |

Publishing sets `Template.publishedVersionId`. Unpublishing clears the published pointer but
keeps the version record.

## Versioning rules

1. A new template gets version 1.
2. Editing a draft updates the draft version.
3. Editing a published template must create a new draft version
   (`POST /admin/templates/:id/versions`), which clones the published version.
4. Publishing a version marks it `PUBLISHED` and points the template at it.
5. Existing generations keep their `templateVersionId` and pricing snapshot.

## Inputs

Each input has:

| Field | Purpose |
| --- | --- |
| `key` | Placeholder key; lowercase, digits, underscore, max 32, starts with a lowercase letter |
| `type` | `TEXT`, `IMAGE`, `SELECT`, `NUMBER`, `TOGGLE` |
| `label` | Display label |
| `helpText` | Optional guidance |
| `required` | Whether the user must supply a value |
| `config` | Type-specific options: options list, min/max/step, default value |
| `mapsTo` | `PROMPT_TEXT`, `REFERENCE_IMAGE`, `START_FRAME`, `END_FRAME`, `MODEL_PARAM` |
| `slot` | Ordering/index for image slots |
| `promptHint` | Guidance for prompt composition |
| `sortOrder` | Form order |

### Placeholders

Prompt templates use two forms:

- `{{key}}` inserts text.
- `@key` inserts an image reference using the model's documented syntax.

Model capabilities define `referenceSyntax`, including the token pattern
(`@Image{n}`, `[Image{n}]`), start index, and whether the prompt must mention each reference.

Validation catches:

- Missing inputs for placeholders.
- Unused inputs.
- Text values bound to image inputs and vice versa.
- Duplicate keys.
- Too many images for the model.
- Missing reference syntax when image mentions are required.
- Missing reference mentions when the model requires them.

## Model capabilities

`Model.capabilities` drives prompt compilation and provider payload construction:

| Capability | Used for |
| --- | --- |
| `mode` | `TEXT_TO_VIDEO`, `IMAGE_TO_VIDEO`, `VIDEO_TO_VIDEO`, `REFERENCE_TO_VIDEO` |
| `promptField` | Provider payload prompt key |
| `negativePromptField` | Provider payload negative prompt key |
| `sourceVideoField` / `sourceVideoIsArray` | Source video binding |
| `aspectRatioField`, `aspectRatios` | Aspect ratio options |
| `durationField`, `durations`, `durationValueType` | Duration options |
| `resolutionField`, `resolutions` | Resolution options |
| `referenceImagesField`, `referenceImagesIsArray`, `maxReferenceImages` | Reference images |
| `referenceSyntax` | How images are referenced in the prompt |
| `extraParams` | Static provider parameters |

Seeded models live in `apps/api/prisma/seed.mjs` and cover Kling, Wan, Seedance, PixVerse,
Grok, Gemini, LTX, Krea, and others. Verify each model's provider documentation before
publishing a template that uses it.

## Admin workflow

1. **Upload media** through `POST /admin/uploads/presign` and `/complete` for preview videos
   and posters.
2. **Create a template** (`POST /admin/templates`) with model, prompt, inputs, and metadata.
3. **Validate bindings.** The API rejects invalid placeholder-input combinations.
4. **Preview pricing** with `POST /admin/templates/pricing-preview`.
5. **Publish** with `POST /admin/templates/:id/publish`.
6. **Iterate** by creating a new version; never mutate a published version.

The admin UI is at `/admin/templates`, `/admin/templates/new`, and `/admin/templates/[id]`.
Pricing and plans are managed at `/admin/settings`.

## Pricing and access

Each version stores:

- `accessLevel`: `FREE` or `PAID`.
- `creditTier`: `LITE`, `STANDARD`, `PREMIUM`, `ULTRA` (legacy label).
- `creditCostOverride`: optional explicit credit cost.
- `estimatedProviderCostMicros`: informational estimate.

Actual cost is resolved from model prices, platform settings, markup overrides, and duration,
resolution, and audio. The tier label alone does not determine cost.

`Template.isFreeEligible` exists on the template record but is not enforced by the generation
path.

## Public API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/templates` | Published templates only |
| GET | `/api/v1/templates/:slug` | Published template by slug |

Both require authentication.

## Known template gaps

1. `accessLevel`, `isFreeEligible`, plan entitlements, watermarking, and queue priority are
   not enforced together.
2. Publishing does not validate that a matching model price exists for every supported
   duration/resolution combination; generation fails later if pricing is missing.
3. `TESTING` status has no distinct behavior.
4. There is no template duplication endpoint; new versions clone the published version only.
5. Preview/poster uploads require R2, and the storage service reads different variable names
   than the API example documents.
6. The worker currently resolves a reference video from `previewAssetId`, which couples the
   template preview to generation input. Confirm this is intentional.

## Related documents

- [API_REFERENCE.md](./API_REFERENCE.md)
- [DATABASE.md](./DATABASE.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md)
