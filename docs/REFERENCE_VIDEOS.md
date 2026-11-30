# Reference Videos

This document describes first-class reference/source-video support. A reference video is an
input video that some models use for motion transfer, editing, or style reference. It is not
the generated output.

## Fields and authority

| Field | Location | Meaning |
| --- | --- | --- |
| `sourceVideoField` | `Model.capabilities` | Provider payload key for the reference video. This is the only source-video binding field. |
| `sourceVideoIsArray` | `Model.capabilities` | Whether the provider expects an array of video URLs. |
| `referenceVideosLimits` | `Model.capabilities` | Verified per-model upload limits. |
| `maxReferenceVideos` | `Model.capabilities` | Legacy/general maximum count; prefer `referenceVideosLimits.maxVideos` when present. |
| `referenceVideoDurationSec` | `TemplateVersion` | Authoritative input/reference duration used for validation and billing. |
| `modelParams.referenceVideoDurationSec` | Legacy `modelParams` | Backward-compatible fallback only. |

`TemplateVersion.durationSec` remains the expected **output** duration. Do not overload it
for the reference video duration.

There is intentionally no separate `referenceVideosField`. When `sourceVideoField` is set,
the template preview asset (`previewAssetId`) is the current reference-video source.

## Admin workflow

The reference-video controls live in step 1 of the template form next to Poster Image:

1. Select a model first. Uploading before a model is selected shows:
   `Select a model before uploading a reference video.`
2. Read the selected model's reference-video requirements. They are generated from
   `referenceVideosLimits` and appear before upload.
3. Choose a video. The browser reads metadata only; it does not parse video bytes on the
   server just to detect duration.
4. Duration auto-fills from the browser's `duration` value. Fractional durations round up
   with `Math.ceil`, so a 5.2s video becomes 6s.
5. The duration input is read-only by default. Use **Edit** to override it and **Done** to
   finish. Editing recalculates the pricing preview on keyup.
6. The preview caption shows the detected aspect ratio and detected duration, not the
   template's output aspect ratio or output duration.

Upload validation happens before asset creation. Duration, file size, and format are checked
against the selected model's limits. On success, the preview URL and duration are set
normally. On failure, no reference asset is created.

## Browser metadata

`apps/web/src/lib/read-video-duration.ts` reads:

- duration in seconds
- width
- height
- detected aspect ratio

The shared validator can check only metadata available without parsing video bytes:
duration, size, and format. Width, height, aspect ratio, and pixel count are checked when the
caller supplies them. Pixel-count limits are intentionally unset in the current configuration
because documented pixel ranges conflict with common 1080×1920 videos and would reject valid
inputs. FPS limits are accepted in the schema for future use but are not currently validated.

## Backend enforcement

The same shared rules are used by API validation:

- `resolveReferenceVideoLimits()` parses and validates `capabilities.referenceVideosLimits`.
- `validateReferenceVideoMetadata()` returns generic field-level issues.
- `referenceVideoSecondsFromVersion()` reads `TemplateVersion.referenceVideoDurationSec`
  first and falls back to `modelParams.referenceVideoDurationSec` only for legacy records.
- `resolveTemplatePricingContext()` determines whether a template has a reference video from
  `sourceVideoField` plus `previewAssetId`.

Validation runs:

1. On template create and update.
2. On publish.
3. Before generation credit reservation.

If limits are absent or invalid, the system makes no assumption about video constraints.
This avoids rejecting inputs based on guessed limits.

## Verified model rules

These rules were verified against official KIE documentation and applied to dev/rehearsal
configuration. Production was not modified by that rollout.

| Model | Reference duration rule | Billing basis when a reference video is present |
| --- | --- | --- |
| Seedance 2 | 2–15s per video; 15s total | With-video rate × (input + output) seconds |
| Seedance 2 Fast | 2–15s per video; 15s total | With-video rate × (input + output) seconds |
| Seedance 2 Mini | 2–15s per video; 15s total; verified formats `mp4`, `mov` | With-video rate × (input + output) seconds |
| Seedance 2.5 | 2–30s per video; 30s total | With-video rate × (input + output) seconds |
| Seedance 2.5 Flash | 2–30s per video; 30s total | With-video rate × (input + output) seconds |
| Gemini Omni 1.2 Flash | Up to 15s | Input-only rate × input duration |

Never copy another model's rate or limit. When provider documentation changes, update the
model capability and the effective-dated `ModelPrice` together, and keep the old price row
append-only.

## Pricing rules

`ModelPrice.billingBasis` is authoritative:

| Value | Billable seconds |
| --- | --- |
| `OUTPUT` | output duration |
| `INPUT` | reference/input duration |
| `INPUT_AND_OUTPUT` | reference/input duration + output duration |

Provider-specific behavior can be stored in `ModelPrice.pricingConfig.rules`. Rules may use
`when.hasReferenceVideo`, `billingBasis`, and `mode` (`per_second`, `separate`, or `fixed`).
The earlier `seconds` key is normalized for legacy seeded rows, but new configuration should
use `billingBasis` and `mode`.

See [AI-MONETZATION.md](./AI-MONETZATION.md) for the full cost and credit calculation.

## Checklist

- [ ] A model is selected before any reference video is uploaded.
- [ ] Requirements are visible before upload.
- [ ] A long invalid clip is rejected before an asset is created.
- [ ] A valid clip auto-fills a positive integer duration.
- [ ] `TemplateVersion.referenceVideoDurationSec` persists the value.
- [ ] Pricing preview changes when the duration changes.
- [ ] Generation validation runs before credits are reserved.
- [ ] No guessed pixel limits are enabled.

## Related documents

- [TEMPLATES.md](./TEMPLATES.md)
- [PROVIDERS.md](./PROVIDERS.md)
- [AI-MONETZATION.md](./AI-MONETZATION.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
