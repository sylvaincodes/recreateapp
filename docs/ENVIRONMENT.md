# Environment Configuration

Configuration is loaded per app from its own working directory. Use placeholders in
documentation and rotate any credential that has ever been committed.

## Required variables

### API (`apps/api/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled Neon PostgreSQL connection string used by Prisma Client |
| `DIRECT_URL` | Yes for migrations | Direct Neon connection string used by Prisma CLI |
| `NEON_AUTH_BASE_URL` | Yes | Neon Auth base URL used to fetch JWKS / verify tokens |
| `WEB_ORIGIN` | Yes | Exact web origin allowed by CORS, no trailing slash |
| `API_PORT` | No | API port, default `4000` |
| `NODE_ENV` | No | `development`, `test`, or `production` |
| `R2_ACCOUNT_ID` | For uploads | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | For uploads | R2 access key |
| `R2_SECRET_ACCESS_KEY` | For uploads | R2 secret key |
| `R2_PUBLIC_BUCKET` | For uploads | Bucket name read by the storage service |
| `R2_PUBLIC_URL` | For uploads | Public base URL read by the storage service |
| `FAL_KEY` | For generations | fal.ai API key |
| `KIE_KEY` | For KIE generations | KIE API key used as the Bearer token; never stored in `ProviderConfig` |
| `STRIPE_SECRET_KEY` | For Stripe | Stripe secret key; required when Stripe provider calls are exercised |
| `STRIPE_WEBHOOK_SECRET` | For webhooks | Stripe webhook signing secret |
| `FFMPEG_PATH` | For watermarking | Path to the ffmpeg binary; defaults to `ffmpeg` on PATH |
| `FFPROBE_PATH` | For watermarking | Path to the ffprobe binary; defaults to `ffprobe` on PATH |
| `WATERMARK_PATH` | For watermarking | Path to the watermark PNG asset; defaults to `assets/watermark.png` next to the app working directory |

> R2 naming: `StorageService` reads `R2_PUBLIC_BUCKET` and `R2_PUBLIC_URL`. The example file
> also lists the legacy `R2_BUCKET` and `R2_PUBLIC_BASE_URL` names for compatibility and
> discovery. Set the names the code reads.

The API validates its environment at boot with `apps/api/src/config/env.schema.ts` and exits
on invalid configuration. `DIRECT_URL` is used by Prisma CLI, not by the running API.

### Worker (`apps/worker/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon PostgreSQL connection string |
| `FAL_KEY` | Yes | fal.ai API key |
| `KIE_KEY` | For KIE generations | KIE API key used as the Bearer token |
| `QSTASH_URL` | Yes | QStash API base URL |
| `QSTASH_TOKEN` | Yes | QStash publish token |
| `QSTASH_CURRENT_SIGNING_KEY` | Yes for webhook verification | Current QStash signing key |
| `QSTASH_NEXT_SIGNING_KEY` | Recommended | Next QStash signing key for rotation |
| `WORKER_PORT` | No | Worker HTTP port, default `4001` |
| `NODE_ENV` | No | Runtime environment |
| `FFMPEG_PATH` | For watermarking | Path to the ffmpeg binary; defaults to `ffmpeg` on PATH |
| `FFPROBE_PATH` | For watermarking | Path to the ffprobe binary; defaults to `ffprobe` on PATH |
| `WATERMARK_PATH` | For watermarking | Path to the watermark PNG asset; defaults to `assets/watermark.png` next to the app working directory |

The worker exposes QStash and fal.ai webhook receivers, so it must be reachable by both
providers. Locally, use a tunnel (for example ngrok or Cloudflare Tunnel) and configure the
provider callback URLs to point at the worker.

> Current gap: `QStashClientService.publish` hardcodes the callback URL
> `http://localhost:4001/api/v1/webhooks/qstash`. This must become configurable before any
> non-local deployment.

### Web (`apps/web/.env.local`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_NEON_AUTH_BASE_URL` | Yes | Neon Auth URL used by the browser client |
| `NEXT_PUBLIC_API_URL` | Yes | API base URL, for example `http://localhost:4000` |
| `NEON_AUTH_BASE_URL` | If server-side auth is used | Same Neon Auth URL for server code |
| `NEON_AUTH_COOKIE_SECRET` | If server-side auth is used | Cookie signing secret |
| `NEXT_PUBLIC_ENABLE_SOCIAL_LOGIN` | No | Enables social login controls in the UI |

`NEXT_PUBLIC_*` variables are embedded in the browser bundle. Never put secrets in them.

## Shared values

These variables must agree across services:

- `DATABASE_URL` - API and worker must point at the same database.
- `NEON_AUTH_BASE_URL` / `NEXT_PUBLIC_NEON_AUTH_BASE_URL` - must be the same Neon Auth project.
- `WEB_ORIGIN` - must exactly match the deployed web origin (scheme, host, port).
- `FAL_KEY` - API uses it for the in-process path; worker uses it for provider calls.
- `KIE_KEY` - API and worker use it as the Bearer token for `KIE` models. It is not stored in
  `ProviderConfig`.

## Secret handling

- Never commit real credentials. Use placeholders such as `postgresql://user:password@host/db`.
- Keep `.env` files out of version control.
- Rotate any Neon password, R2 key, QStash token, fal.ai key, KIE key, Stripe key, or cookie
  secret that has appeared in a committed file or shared document.
- Never place provider keys in `ProviderConfig`, generation snapshots, logs, or user-facing
  errors.
- Use separate credentials per environment (local, staging, production).
- Restrict R2 credentials to the specific bucket and required operations.
- Store production secrets in AWS Secrets Manager or SSM Parameter Store, injected at
  container runtime. Do not bake them into Docker images.

## CORS and cookies

- The API sets `Access-Control-Allow-Origin` to `WEB_ORIGIN` and does not allow credentials.
- The browser sends a Neon Auth bearer token, not the auth cookie, to the API.
- Browser-to-Neon-Auth requests use credentialed fetches; the Neon Auth project must allow
  the web origin as a trusted redirect/callback URL.

## Environment checklist

- [ ] API boots without environment validation errors
- [ ] `GET /api/v1/health` succeeds
- [ ] Worker logs QStash dispatch without authentication errors
- [ ] Web sign-in returns a token (`authClient.token()` is not `undefined`)
- [ ] API accepts the token and creates a `Profile`
- [ ] R2 presign and upload complete successfully
- [ ] The selected provider key is present: `FAL_KEY` and/or `KIE_KEY`
- [ ] Stripe webhook signature verification succeeds in test mode
- [ ] No real secrets are present in tracked files

## Related documents

- [GETTING_STARTED.md](./GETTING_STARTED.md)
- [PROVIDERS.md](./PROVIDERS.md)
- [SECURITY.md](./SECURITY.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)
