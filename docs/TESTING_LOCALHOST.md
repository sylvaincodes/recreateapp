# Localhost Testing

This document covers how to run and test the Recreate stack entirely on localhost,
including local provider callbacks, Stripe webhooks, QStash delivery, and video
watermarking with ffmpeg.

## Prerequisites

- Node.js 22+
- pnpm
- Docker (for R2 emulation or container checks)
- ffmpeg 8.0+ installed locally
- Stripe CLI (for webhook testing)

Start the full stack:

```powershell
pnpm run dev
```

This starts:
- API on `http://localhost:4000`
- Worker on `http://localhost:4001`
- Web on `http://localhost:3000`

Each app loads `.env` from its own working directory.

## Local provider callbacks

The worker exposes webhook receivers that fal.ai and QStash call. Neither provider can
reach `localhost` directly, so you need a local tunnel.

### Tunnel options

| Tool | Command | Typical public URL |
| --- | --- | --- |
| Cloudflare Tunnel | `cloudflared tunnel --url http://localhost:4001` | `https://xxx.trycloudflare.com` |
| ngrok | `ngrok http 4001` | `https://xxx.ngrok-free.app` |

Forward the worker's webhook paths:

- fal.ai: `https://<tunnel>/api/v1/webhooks/fal`
- QStash: `https://<tunnel>/api/v1/webhooks/qstash`

Configure these URLs in the provider dashboards. For local-only development, you can
also point QStash callbacks at the hardcoded default:

```
http://localhost:4001/api/v1/webhooks/qstash
```

> Current gap: `QStashClientService.publish` hardcodes
> `http://localhost:4001/api/v1/webhooks/qstash`. This must become configurable before
> any non-local deployment.

### Stripe webhooks locally

Use the Stripe CLI to forward events to the API:

```powershell
stripe login
stripe listen --forward-connect-to http://localhost:4000/api/v1/webhooks/stripe
```

Copy the printed `whsec_...` secret into `apps/api/.env` as `STRIPE_WEBHOOK_SECRET`,
then restart the API.

## Testing watermarking locally

### Verify ffmpeg and ffprobe

From the project root:

```powershell
ffmpeg -version
ffprobe -version
```

Both should print version information. If not, install ffmpeg:

- Windows: `winget install ffmpeg` or download from ffmpeg.org
- macOS: `brew install ffmpeg`
- Linux: `apt-get install -y ffmpeg`

### Verify watermark assets

The watermark PNG must be present in each app's assets directory:

- `apps/api/assets/watermark.png`
- `apps/worker/assets/watermark.png`

These are copies of `apps/web/public/logo/watermark.png` (965×230 RGBA).

### Generate a sample watermarked video

Create an 8-second 9:16 test clip and apply the watermark:

```powershell
ffmpeg -hide_banner -loglevel error -y -ss 0 -t 8 -i "apps/web/public/videos/short_1.mp4" -c copy tmp/short_1_8s.mp4
ffmpeg -hide_banner -loglevel error -y -i "tmp/short_1_8s.mp4" -i "apps/web/public/logo/watermark.png" -filter_complex "[1:v]scale=778:199,format=rgba,colorchannelmixer=aa=0.7[wm];[0:v][wm]overlay=54:134:format=auto:eof_action=repeat[v]" -map "[v]" -map 0:a? -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a copy -movflags +faststart tmp/watermark-sample.mp4
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration -of csv=p=0 tmp/watermark-sample.mp4
```

Expected output: `1080,1920,8.000000`.

Copy the sample into the web public directory for browser review:

```powershell
Copy-Item "tmp/watermark-sample.mp4" -Destination "apps/web/public/videos/watermark-sample.mp4"
```

View at `http://localhost:3000/videos/watermark-sample.mp4`.

## Local test commands

| Scope | Command |
| --- | --- |
| API unit tests | `pnpm --filter @repo/api test` |
| API coverage | `pnpm --filter @repo/api test:cov` |
| API e2e | `pnpm --filter @repo/api test:e2e` |
| Worker tests | `pnpm --filter @repo/worker test` |
| Web tests | `pnpm --filter @repo/web test` |
| Shared package tests | `pnpm --filter @repo/shared test` |
| Lint | `pnpm lint` |
| Build | `pnpm build` |

### Watermark-specific tests

- `packages/shared/src/video/watermark.test.ts` — layout math and ffmpeg dimension checks.
- `apps/api/src/generations/generations.service.spec.ts` — eligibility, upload, sanitization.
- `apps/api/src/subscriptions/subscriptions.service.spec.ts` — paid-subscription good-standing.
- `apps/worker/src/generations/generation-processor.service.spec.ts` — flag pass-through and `_outputUrl` scrubbing.
- `apps/worker/src/storage/output-storage.service.spec.ts` — watermarked upload path.

Run all shared tests:

```powershell
pnpm --filter @repo/shared test
```

## Manual QA checklist

### Local smoke

1. API health returns `ok`.
2. Sign up and verify the profile is created.
3. Promote the user to admin.
4. Create a category, a model price, and platform pricing settings.
5. Create a template with a text input and a reference image input.
6. Preview pricing.
7. Publish the template.
8. Upload a reference image.
9. Generate a video and confirm status transitions and output URL.
10. Check the credit ledger and balance.
11. Force a failure and confirm the refund.
12. Open each admin page and confirm no runtime errors.

### Watermark

1. Confirm `WATERMARK_PATH` resolves to a readable PNG on both API and worker.
2. Generate a video as a free user; confirm the output contains the watermark.
3. Generate a video as a user with a paid subscription in good standing; confirm no watermark.
4. Generate a video as an admin; confirm no watermark.
5. Confirm the output dimensions are unchanged (1080×1920 stays 1080×1920).
6. Confirm ffmpeg failure causes generation failure and refund, with no clean asset exposed.

### Stripe webhooks locally

1. `stripe login` and forward events to `http://localhost:4000/api/v1/webhooks/stripe`.
2. Set `STRIPE_WEBHOOK_SECRET` and restart the API.
3. Send a test event: `stripe trigger checkout.session.completed`.
4. Confirm the API records a `BillingWebhookEvent`.
5. Send the same event twice; confirm idempotency.

## CI recommendations

```yaml
# Pseudocode
- pnpm install --frozen-lockfile
- pnpm lint
- pnpm build
- pnpm --filter @repo/api test
- pnpm --filter @repo/worker test
- pnpm --filter @repo/web test
- pnpm --filter @repo/api test:e2e
```

Add secret scanning (`gitleaks` or GitHub secret scanning), dependency auditing, and a
migration dry run against a disposable Neon branch.

## Related documents

- [TESTING.md](./TESTING.md)
- [STRIPE.md](./STRIPE.md)
- [ENVIRONMENT.md](./ENVIRONMENT.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [GETTING_STARTED.md](./GETTING_STARTED.md)
