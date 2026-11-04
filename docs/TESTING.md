# Testing

## Test commands

| Scope | Command |
| --- | --- |
| API unit tests | `pnpm --filter @repo/api test` |
| API coverage | `pnpm --filter @repo/api test:cov` |
| API e2e | `pnpm --filter @repo/api test:e2e` |
| Worker tests | `pnpm --filter @repo/worker test` |
| Web tests | `pnpm --filter @repo/web test` |
| Shared package tests | `pnpm --filter @repo/shared test` (if configured) |
| Lint | `pnpm lint` |
| Build | `pnpm build` |

Vitest is used across workspaces. The web tests use jsdom and Testing Library.

## Existing coverage

The suite is intentionally thin. Current tests focus on:

- **API auth**: JWT verification, profile upsert, `AuthGuard`, `RolesGuard`, suspended/banned
  status, edge-runtime token verification.
- **API scaffold**: app controller.
- **Web**: template form error mapping, upload state, template form component behavior.
- **Shared**: placeholder parsing and binding validation, slug normalization, pricing math.

There are no worker tests, no billing webhook tests, no credit-ledger integration tests, and
no end-to-end browser tests.

## Test data and isolation

- Unit tests mock Prisma; they do not need a database.
- Integration and e2e tests should use a dedicated Neon branch or database.
- Never run destructive tests against production or a shared staging database.
- Use unique emails, slugs, and idempotency keys per test.
- Clean up generations, buckets, and transactions after integration tests.

## Priority test matrix

### API

| Area | Cases |
| --- | --- |
| Auth | Missing/malformed token, expired token, missing claims, suspended/banned, role denial |
| Generations | Invalid template, unpublished template, inactive model, binding failure, missing price, insufficient credits, successful reservation, idempotency |
| Pricing | Price selection by resolution/audio/duration, effective windows, markup override, credit override, zero-cost rejection |
| Credits | Reserve allocation order, capture, refund to buckets, adjust, cached balance consistency |
| Subscriptions | Create subscription, grant current period, idempotent grant, period rollover, provider IDs |
| Credit packs | Active-only listing, purchase creates bucket and profile balance |
| Stripe webhooks | Signature verification, duplicate event, checkout completed, invoice paid/failed, subscription deleted, refund |
| Uploads | Presign validation, owner check, expiry, content type, size, completion |
| Authorization | Every admin route rejects non-admin; every user route scopes to caller |

### Worker

| Area | Cases |
| --- | --- |
| Submit | Success, provider error, ambiguity, retry exhaustion |
| Poll | Pending, completed, failed, timeout, missing request ID |
| Finalize | Download, upload, asset creation, retry, empty output URL |
| Failure | Refund exactly once, terminal states are idempotent |
| Outbox | Claiming, locking, stale lock recovery, backoff, max attempts |
| Webhooks | Valid/invalid signatures, unknown request ID, terminal generation |

### Web

| Area | Cases |
| --- | --- |
| Auth | Sign-in, sign-up, OTP flow, token retrieval failure |
| Dashboard | Credit balance, generation list, generation status |
| Templates | Form validation, upload state, submit success/failure |
| Admin | Template create/edit/publish, settings tabs, plan and pack CRUD |
| Errors | API error mapping, timeout, unauthorized redirect |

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

### Billing

1. Seed plans and packs.
2. Replace placeholder Stripe price IDs with test-mode IDs.
3. Exercise checkout (after the endpoint is implemented).
4. Send test webhooks with the Stripe CLI.
5. Confirm subscription, bucket, grant, and ledger records.
6. Test duplicate webhook delivery.
7. Test payment failure and cancellation.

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

## Definition of done for a change

- Unit tests for new pure logic.
- Integration test for new database behavior.
- Authorization test for new or changed routes.
- Updated docs for behavior, env, schema, or API changes.
- `pnpm lint` and `pnpm build` pass.
- No new real secrets in tracked files.

## Related documents

- [GETTING_STARTED.md](./GETTING_STARTED.md)
- [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md)
- [API_REFERENCE.md](./API_REFERENCE.md)
