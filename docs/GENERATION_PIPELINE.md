# Generation Pipeline

This document covers how a generation moves from an HTTP request to a stored video, including
the two current execution paths and their known failure modes.

## Overview

There are two paths in the codebase:

1. **API in-process path** - `GenerationsService.processGeneration` submits through the shared
   provider registry (fal.ai or KIE) and polls inside the API process. It runs fire-and-forget
   after the HTTP response.
2. **Worker durable path** - the API writes a `Generation` and an `OutboxEvent`; the worker
   dispatches through QStash and handles submit/poll/finalize.

Only one path should own a generation. Today the API path is the one invoked by
`POST /generations`; the worker path exists and is wired to QStash and fal.ai webhooks but is
not triggered by generation creation. Provider selection is driven by `Model.providerKey`;
see [PROVIDERS.md](./PROVIDERS.md).

## State machine

```mermaid
stateDiagram-v2
    [*] --> QUEUED: API creates generation + reserves credits
    QUEUED --> SUBMITTING: worker submit starts
    QUEUED --> PROCESSING: API in-process path
    SUBMITTING --> PROCESSING: provider request accepted
    SUBMITTING --> AMBIGUOUS_SUBMISSION: submit outcome unknown
    AMBIGUOUS_SUBMISSION --> PROCESSING: reconciliation finds request
    PROCESSING --> FINALIZING: provider completed
    FINALIZING --> COMPLETED: output stored + credits captured
    QUEUED --> FAILED: unrecoverable error
    SUBMITTING --> FAILED: retries exhausted
    PROCESSING --> FAILED: provider failure or timeout
    FINALIZING --> FAILED: storage failure or retries exhausted
    FAILED --> [*]
    COMPLETED --> [*]
```

`CANCELLED` exists in the enum but no transition writes it.

## Generation creation

`POST /api/v1/generations`:

1. If an idempotency key were accepted, return the existing generation. The current schema
   does not include the field, so this is effectively disabled.
2. Load the template, its published version, inputs, model, and model prices.
3. Reject if the template is not `PUBLISHED`, the model is inactive, or bindings are invalid.
4. Resolve the reference-video context from `sourceVideoField`, `previewAssetId`, and
   `TemplateVersion.referenceVideoDurationSec`. Validate verified duration/size/format limits
   before reserving credits. See [REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md).
5. Resolve pricing:
   - Select the matching `ModelPrice` for resolution/audio/variant and effective window.
   - Choose billable seconds from `billingBasis`: output, input, or input + output.
   - Compute provider cost in micro-USD.
   - Apply model-specific markup or platform default.
   - Convert to credits and apply `creditCostOverride` if set.
6. Reject non-free generations with zero price.
7. Reserve credits through `CreditsService.reserveCredits`.
8. Create `Generation` with pricing snapshot and status `QUEUED`.
9. Write an audit log.
10. Start processing.

Important: the reservation is not in the same database transaction as the generation create.
If generation creation fails after reservation, the reservation can be orphaned. See
[BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md).

## Provider selection

`Model.providerKey` selects an adapter from the shared registry:

| Provider | Submit/poll mechanism | Credential |
| --- | --- | --- |
| `FAL` | fal queue submit/status/result | `FAL_KEY` |
| `KIE` | `jobs/createTask` then `jobs/recordInfo` | `KIE_KEY` |

The sequence diagram below uses fal.ai as an example. KIE follows the same internal state
machine but uses the KIE task endpoints and does not use a webhook receiver in this
repository. The KIE key is sent as a Bearer token and is read from the environment only.

User-facing errors are generic. Provider names, raw provider messages, keys, prompts, signed
URLs, query secrets, data URIs, and raw URL values must not be returned or logged.

## API in-process path

```mermaid
sequenceDiagram
    participant A as API
    participant F as fal.ai
    participant R as R2
    participant D as DB

    A->>A: processGeneration (fire-and-forget)
    A->>D: status = PROCESSING
    A->>A: compile prompt from input values
    A->>F: fal.queue.submit
    F-->>A: request_id
    loop every 3s, max 200 attempts
        A->>F: fal.queue.status
        F-->>A: status
    end
    A->>F: fal.queue.result
    F-->>A: output URL
    A->>F: download output
    A->>A: apply watermark if generation.watermarked is true
    A->>R: presigned PUT
    A->>D: Asset + COMPLETED
    Note over A,D: creditsSpent set, no CAPTURE transaction
```

On failure, the API marks `FAILED` and calls `refundCredits`, which increments
`Profile.credits` but does not restore bucket allocations.

## Worker durable path

### Outbox

`OutboxEvent` is a transactional outbox. Events have `PENDING`, `PUBLISHED`, or `FAILED`
status and a unique `(generationId, jobType)` pair.

The dispatcher:

1. Recovers stale locks older than five minutes.
2. Polls every two seconds for up to ten pending events due now.
3. Claims rows by setting `lockedAt` and `lockedBy`.
4. Publishes to QStash.
5. Marks the event `PUBLISHED`, or retries with exponential backoff capped at five minutes.
6. Marks `FAILED` after ten attempts.

### Job handlers

The worker exposes `POST /api/v1/webhooks/qstash`, verifies the signature, and dispatches:

| Job | Handler | Behavior |
| --- | --- | --- |
| `generation.submit` | `processSubmit` | Submit to provider; on success set `PROCESSING` and queue poll |
| `generation.poll` | `processPoll` | Poll provider; on completion set `FINALIZING` and queue finalize |
| `generation.finalize` | `processFinalize` | Download output, upload to R2, mark `COMPLETED` |

Retry limits:

- Submit: 5 attempts.
- Poll: 120 attempts, roughly six minutes at three-second intervals.
- Finalize: 5 attempts.

When a limit is exceeded, the generation is failed and credits are refunded.

### fal.ai webhook

The worker exposes `POST /api/v1/webhooks/fal`, verifies a signature derived from `FAL_KEY`,
and calls `handleFALWebhook`:

- Completed/Succeeded: set `FINALIZING` and queue finalize.
- Failed: fail the generation and refund.
- Other statuses: log only.
- Already completed/failed: ignore.

## Credits during generation

| Event | Ledger effect |
| --- | --- |
| Reservation | `RESERVE` rows, one per allocated bucket, plus decrement of `Profile.credits` |
| Completion (worker) | `CAPTURE` row with `amount = creditsReserved` |
| Completion (API path) | `creditsSpent` set, but no `CAPTURE` row |
| Failure | `REFUND` row plus increment of `Profile.credits` |

The worker captures by writing a ledger row directly instead of calling
`CreditsService.captureCredits`. This is faster but duplicates logic.

## Failure handling

| Failure | Current behavior |
| --- | --- |
| Missing `FAL_KEY` | Generation fails; credits refunded |
| Missing `KIE_KEY` for a `KIE` model | Generation fails with a generic provider error; credits refunded |
| Invalid reference-video duration or format | Rejected before credit reservation |
| Provider submit error | API path fails immediately; worker path retries up to 5 times |
| Provider timeout | API path fails after about 6 minutes; worker poll exhaustion fails |
| No output URL | Generation fails and refunds |
| R2 upload failure | Generation fails and refunds |
| Watermark failure | Generation fails and refunds; no clean asset is exposed |
| Worker restart during processing | `recoverStuckGenerations` fails and refunds `PROCESSING` jobs, or retries `QUEUED` jobs |
| `AMBIGUOUS_SUBMISSION` | Queues a poll using the stored request ID |

## FFmpeg video processing

Each app runs system ffmpeg and ffprobe at runtime. The Dockerfiles install ffmpeg
in the `node:22-slim` runtime stage, and `WATERMARK_PATH` points to the copied logo
asset (`apps/api/assets/watermark.png` / `apps/worker/assets/watermark.png`).

### Watermark placement

Shared config lives in `packages/shared/src/video/watermark.types.ts`:

- Position: top-left
- Left margin: `5%` of video width
- Top margin: `7%` of video height
- Width: `72%` of video width
- Opacity: `0.70` applied via `colorchannelmixer=aa=0.70`
- Output dimensions: unchanged (base video is not scaled)

### Filter graph

```
[1:v]scale=W:H,format=rgba,colorchannelmixer=aa=0.70[wm];
[0:v][wm]overlay=X:Y:format=auto:eof_action=repeat[v]
```

The overlay input is a single PNG; `eof_action=repeat` holds the frame for the full
video duration without `-loop 1` or `-shortest`. Audio is copied through with
`-c:a copy -map 0:a?`.

### FFmpeg args

```
-hide_banner -loglevel error -y -i <input> -i <watermark>
-filter_complex <filter>
-map [v] -map 0:a?
-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p
-c:a copy -movflags +faststart <output>
```

### Environment

| Variable | Purpose |
| --- | --- |
| `FFMPEG_PATH` | Path to ffmpeg; defaults to `ffmpeg` on PATH |
| `FFPROBE_PATH` | Path to ffprobe; defaults to `ffprobe` on PATH |
| `WATERMARK_PATH` | Path to the watermark PNG asset |

### Failure handling

Watermarking is fail-closed. If ffmpeg is missing, fails mid-processing, or the input
is not a valid video, the generation fails and credits are refunded. No clean/unwatermarked
asset is exposed.

## Known pipeline gaps

1. **The API path is active, the worker path is not connected to generation creation.**
   Choose one owner before production.
2. **Reservation and generation creation are not atomic.**
3. **API refunds do not restore bucket allocations**, so a failure can permanently consume
   subscription bucket credits while increasing the cached balance.
4. **The worker's finalize reads `_outputUrl` from `inputValuesJson`**, but the fal webhook
   handler does not write that field before queueing finalize. A webhook-triggered finalize
   can therefore upload an empty URL. The poll handler does write `_outputUrl`.
5. **QStash publish hardcodes `http://localhost:4001`** as the destination, so the worker
   path cannot work outside local development without a code change.
6. **QStash and fal signature algorithms must be verified against provider documentation**
   before production. The current implementation uses simple HMAC constructions.
7. **No cancellation path** exists for queued or running generations.
8. **No dead-letter UI or replay API** exists for failed outbox events.

## Operational queries

```sql
-- Stuck generations
SELECT id, status, "createdAt", "attemptSubmitting", "attemptPolling", "attemptFinalizing"
FROM "Generation"
WHERE status IN ('QUEUED', 'SUBMITTING', 'PROCESSING', 'FINALIZING')
ORDER BY "createdAt" ASC;

-- Failed outbox events
SELECT id, "jobType", "generationId", attempts, "updatedAt"
FROM "OutboxEvent"
WHERE status = 'FAILED'
ORDER BY "updatedAt" DESC;

-- Recent failures with reasons
SELECT id, "userId", "failureReason", "completedAt"
FROM "Generation"
WHERE status = 'FAILED'
ORDER BY "createdAt" DESC
LIMIT 50;
```

## Related documents

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [PROVIDERS.md](./PROVIDERS.md)
- [REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md)
- [OPERATIONS_RUNBOOK.md](./OPERATIONS_RUNBOOK.md)
- [AI-MONETZATION.md](./AI-MONETZATION.md)
