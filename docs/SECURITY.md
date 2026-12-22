# Security

This document describes the current security controls, the threats they address, and the
gaps that must be closed before production.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Use one of these private channels:

1. **GitHub Private Vulnerability Reporting** (preferred): open the repository's **Security** tab and click **Report a vulnerability**.
2. **Email:** `security@your-domain.example` (replace with a real project security contact before going public).

Include, when possible:

- A clear description of the issue and affected component
- Steps to reproduce or a proof of concept
- Impact assessment (what an attacker can do)
- Any suggested fix or mitigation

We aim to acknowledge reports within 3 business days and provide a status update after triage. If the issue is confirmed, we will coordinate a fix and disclosure timeline with you.

## Authentication

- Neon Auth issues JWTs to the web client.
- The web client sends `Authorization: Bearer <token>` to the API.
- `AuthGuard` verifies the token and upserts a `Profile` keyed by the token subject
  (`authUserId`).
- The API never trusts a client-supplied role or user ID.
- Suspended and banned profiles are rejected with `403`.

Risks:

- Email verification is read from the token but not enforced by guards. Decide whether
  unverified users may generate.
- There is no token revocation list beyond Neon Auth's own session handling.
- There is no rate limiting on authentication-adjacent endpoints.
- User can sign up with multiple account from same IP address.

## Authorization

Roles:

| Role | Intended access |
| --- | --- |
| `USER` | Own profile, published templates, own generations, own credits |
| `TEMPLATE_EDITOR` | Template authoring and uploads |
| `MODERATOR` | Reserved; no distinct permissions implemented |
| `SUPPORT` | Reserved; no distinct permissions implemented |
| `ADMIN` | All admin endpoints |

`RolesGuard` checks the profile role against route metadata. Object-level authorization is
implemented for generations by filtering on the caller's profile.

Risks:

- User subscription and credit-pack routes read `req.user.id`, which the guard does not set.
  Fixing this must also ensure they use the authenticated profile, not a body parameter.
- Admin endpoints have no additional MFA requirement.
- Role changes are made directly in the database; there is no admin role-management API.

## CORS and browser security

- API CORS origin is exactly `WEB_ORIGIN`.
- Allowed headers are `Authorization` and `Content-Type`.
- Credentials are disabled for API CORS; the API uses bearer tokens.
- Neon Auth requests use cookies and require correct trusted-origin configuration.

Risks:

- A misconfigured `WEB_ORIGIN` either breaks the app or opens cross-origin access.
- No Content Security Policy is configured in the Next.js app by default.
- No CSRF concern for the API because it does not use cookies, but Neon Auth cookie flows
  still need standard CSRF protections from the auth provider.

## Input validation

- Zod schemas validate request bodies for templates, pricing, plans, credit packs, and
  generations.
- The global `ValidationPipe` uses whitelist and `forbidNonWhitelisted`, so unexpected
  fields are rejected.
- Template placeholders and bindings are validated before generation.
- Upload content types and sizes are validated before presigning.

Risks:

- Some controllers use plain `@Body()` without Zod (models, prices, categories, credit tiers).
  They rely on TypeScript types that do not exist at runtime.
- `GET` query parameters are parsed with `parseInt` without bounds checks.
- No explicit maximum request body size is configured at the API layer.

## File uploads

- Only `ADMIN` and `TEMPLATE_EDITOR` can request presigned uploads.
- Allowed content types: MP4, MOV, WebM, JPEG, PNG, WebP, AVIF.
- Maximum declared size: 250 MB.
- Object keys are generated server-side with UUIDs and sanitized filenames.
- Upload sessions expire after 10 minutes and are owner-checked on completion.

Risks:

- The declared size is optional and the presigned URL may not enforce it unless
  `ContentLength` is set. Complete step verifies the actual object with `HeadObject`.
- Uploaded media is not scanned for malware.
- `Asset.moderationStatus` exists but no moderation workflow enforces it.

## Webhooks

### Stripe

- Signature verified with `STRIPE_WEBHOOK_SECRET`.
- Event ID is checked against `BillingWebhookEvent` before processing.
- Processing is marked complete even though handlers are stubs.

Risks:

- Idempotency record is written before side effects, so a crash after recording but before
  processing would drop the event permanently.
- No replay mechanism.

### QStash

- Requires `upstash-signature` and a configured signing key.
- Uses HMAC-SHA256 of the raw body with the current or next signing key.

Risk: verify the exact signature format against Upstash documentation before production;
provider schemes can include timestamps and destination URLs.

### fal.ai

- Requires `fal-signature` and derives an HMAC from `FAL_KEY`.
- Uses timing-safe comparison.

Risk: verify the provider's documented signing algorithm. Do not assume an API key doubles
as a webhook signing secret.

## Secrets

- Secrets are loaded from environment variables.
- Docs and examples must use placeholders only.
- Production should use AWS Secrets Manager or SSM Parameter Store.

Critical issues:

- The repository has contained live-looking Neon, R2, QStash, and Stripe credentials in
  tracked env files. **Rotate every credential that has been committed.**
- Do not print secrets at startup. `ConfigModule` currently logs whether the Stripe secret is
  loaded, which is safe, but avoid expanding this to values.
- The web bundle must never contain server secrets; only `NEXT_PUBLIC_*` values are safe.

## Data protection

- Neon connections use TLS (`sslmode=require`).
- R2 objects are served through a public base URL for previews/posters; outputs must be
  treated as potentially public unless the bucket is private and access is signed.
- Audit logs record actor, action, entity, and before/after snapshots for sensitive actions.
- Credit and billing records are append-only by convention.

Risks:

- No encryption-at-rest configuration is managed by this repository; rely on Neon and R2.
- No PII retention or deletion workflow exists.
- No data export endpoint exists for users.

## Logging and monitoring

- API logs method, URL, status, and duration.
- Worker logs job dispatch and generation transitions.
- Auth failures log reasons without tokens.
- Provider errors may include response bodies; review for sensitive content.

Risks:

- No structured JSON logging.
- No alerting on repeated auth failures, webhook signature failures, or credit drift.
- No audit of admin reads.

## Recommended production hardening

1. Rotate all committed credentials and add secret scanning to CI.
2. Fix identity/context bugs in credits, subscriptions, and credit-pack controllers.
3. Add rate limiting at the ALB/WAF and API level.
4. Add WAF managed rules in front of CloudFront and the ALB.
5. Enforce email verification or explicitly allow unverified users.
6. Add malware scanning and moderation enforcement for uploads.
7. Use private R2 buckets with signed reads for generated outputs.
8. Add structured logs, request IDs, and alarms for security-relevant events.
9. Require MFA for admin access through the identity provider.
10. Add integration tests for authorization on every admin route.


## Proposed implementation order:
1. Authorization and money: profile-ID fixes, disable/gate direct grants, email verification, missing Zod validation, bounded queries.
2. Webhooks: Stripe raw body/signature/idempotency, QStash official JWT verification, fal ED25519/JWKS, configurable callback URL, replay protection, tests.
3. Uploads/abuse: mandatory size and content checks, post-upload enforcement, moderation approval gate, API rate limiting, body-size limits.
4. Browser/secrets/dependencies: strict origin validation, web env fail-fast, CSP/security headers, dependency upgrades, secret scanning/CI, sanitized examples, docs updates.
5. External-only blockers: admin MFA, malware scanning, private R2 signed reads, PII retention/export, WAF/alarms.


## Related documents

- [ENVIRONMENT.md](./ENVIRONMENT.md)
- [API_REFERENCE.md](./API_REFERENCE.md)
- [OPERATIONS_RUNBOOK.md](./OPERATIONS_RUNBOOK.md)
- [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md)
