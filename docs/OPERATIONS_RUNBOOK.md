# Operations Runbook

Use this guide for local and production incidents. Always record the incident start time,
impact, actions taken, and resolution.

## First response

1. Check the public health endpoint.
2. Check API, worker, and web task status in AWS ECS.
3. Check recent deploys and migrations.
4. Check CloudWatch logs for the affected service.
5. Identify whether the failure is database, provider, queue, storage, auth, or billing.
6. Pause risky automation (outbox dispatch, deploys) before making state changes.

## Health checks

| Service | Check | Expected |
| --- | --- | --- |
| API | `GET https://api.example.com/api/v1/health` | `200 { "status": "ok" }` |
| Web | `GET https://app.example.com` | `200` and sign-in renders |
| Worker | Internal TCP/HTTP check on `WORKER_PORT` | Task healthy; webhooks accepted |
| Database | `SELECT 1` from a one-off task | `1` |
| QStash | Worker logs show signed job deliveries | No signature failures |
| R2 | Presign and upload a small test file | Upload completes and asset exists |

The API health endpoint does not check dependencies, so also verify database and provider
connectivity during an incident.

## Common incidents

### API returns 500 on most requests

Check:

- ECS task health and recent restarts.
- CloudWatch for `Prisma`, `Neon`, `ECONNREFUSED`, or environment validation errors.
- Neon status and connection limits.
- Recent migrations.
- `STRIPE_SECRET_KEY` presence: the API env schema requires it and the Stripe provider
  throws if it is missing.

Actions:

- Roll back the task definition if a deploy caused it.
- Restart tasks if connections are exhausted.
- Scale API tasks if CPU or memory is saturated.

### Users cannot sign in

Check:

- Neon Auth status.
- `NEON_AUTH_BASE_URL` and `NEXT_PUBLIC_NEON_AUTH_BASE_URL` match.
- Trusted origins and redirect URLs include the production web origin.
- JWT plugin is enabled.
- Browser console for CORS or cookie errors.

### API returns 401 for valid users

Check:

- The web request includes a bearer token.
- API and web point at the same Neon Auth project.
- JWKS URL is reachable from the API.
- Token issuer/audience expectations match Neon Auth.
- User status is not `SUSPENDED` or `BANNED` (that returns 403).

### API returns 403 `Insufficient role`

Confirm the `Profile.role` value. Promote with:

```sql
UPDATE "Profile" SET role = 'ADMIN' WHERE email = 'admin@example.com';
```

The user must sign out and back in if the client caches role-dependent UI.

### Credits endpoint returns `Profile ... not found`

Known bug: credits routes pass the auth subject instead of `Profile.id`. Confirm in logs that
the ID looks like a Neon Auth subject rather than a profile UUID. Fix the controller to use
`req.profile.id`, then redeploy. Until fixed, use direct database reads for support.

### Subscription or credit-pack endpoint crashes

Known bug: user controllers read `req.user.id`, which is undefined. Fix to
`req.profile.id` and redeploy.

### Generation stuck in `QUEUED`

Check:

- API logs for `processGeneration` errors.
- `FAL_KEY` configured.
- Worker outbox dispatcher running.
- `OutboxEvent` rows for the generation.
- QStash publish errors in worker logs.
- The hardcoded QStash callback URL (`localhost:4001`) in non-local environments.

Actions:

- If using the API in-process path, restart the API task or call the generation recovery.
- If using the worker path, fix the callback URL and requeue the outbox event.
- If the provider may have accepted the job, do not resubmit blindly; reconcile by
  `providerRequestId`.

### Generation stuck in `PROCESSING`

Check:

- Provider request ID and fal.ai dashboard.
- `attemptPolling`.
- Worker poll job deliveries.
- API in-process poll loop logs.

Actions:

- If the provider completed, trigger finalize.
- If the provider failed, fail the generation and refund.
- If the provider is still running, wait.
- Avoid refunding and resubmitting until you confirm provider state.

### Generation stuck in `FINALIZING`

Check:

- `_outputUrl` in `inputValuesJson`.
- R2 credentials and bucket CORS.
- Worker finalize attempts.
- Output size and network egress.

Note: fal webhook-triggered finalize can receive an empty output URL. If `_outputUrl` is
empty, recover the provider output and requeue finalize with the URL stored in
`inputValuesJson`.

### Outbox backlog grows

Check:

```sql
SELECT status, COUNT(*) FROM "OutboxEvent" GROUP BY status;
SELECT * FROM "OutboxEvent" WHERE status = 'PENDING' ORDER BY "nextRunAt" LIMIT 50;
```

Causes:

- QStash credentials invalid.
- Hardcoded localhost callback URL.
- Worker down.
- Provider webhook endpoint unreachable.
- Events locked by a crashed worker (locks recover after five minutes).

Actions:

- Restore worker connectivity.
- Fix QStash configuration.
- Requeue `FAILED` events after confirming idempotency.
- Do not delete outbox rows while diagnosing.

### Webhook signature failures

Stripe:

- Confirm the endpoint secret matches `STRIPE_WEBHOOK_SECRET`.
- Confirm the raw body is used, not parsed JSON.
- Check for a proxy that rewrites the body.

QStash:

- Confirm current and next signing keys.
- Confirm the worker receives the raw body.
- Verify the signature implementation against Upstash documentation.

fal.ai:

- Confirm `FAL_KEY` is the same key configured for webhook signing.
- Verify the signature algorithm against fal.ai documentation.

### R2 uploads fail

Check:

- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
- `R2_PUBLIC_BUCKET` and `R2_PUBLIC_URL`, which are the names the storage service reads.
- Bucket CORS allows `PUT` and `GET` from `WEB_ORIGIN`.
- Presigned URL has not expired (10 minutes).
- Object size and content type restrictions.

### Credit drift

Compare cached balance and bucket totals:

```sql
SELECT p.id, p.email, p.credits,
       COALESCE(SUM(b."remainingAmount"), 0) AS bucket_total,
       p.credits - COALESCE(SUM(b."remainingAmount"), 0) AS drift
FROM "Profile" p
LEFT JOIN "CreditBucket" b ON b."userId" = p.id
GROUP BY p.id, p.email, p.credits
HAVING p.credits <> COALESCE(SUM(b."remainingAmount"), 0)
ORDER BY drift DESC;
```

Actions:

- Prefer creating corrective buckets and `ADJUST` transactions over editing rows.
- Document every manual correction with the user, amount, reason, and approver.
- Use `POST /api/v1/admin/credits/adjust` when the controller identity bug is fixed.

### Subscription not granting credits

Check:

- `UserSubscription` row exists and status is `ACTIVE`.
- Current period dates are correct.
- `CreditGrant` for the period idempotency key.
- Stripe invoice event delivery.
- Webhook handler logs (currently stubs).

Actions:

- Create the subscription through `SubscriptionsService.createSubscription`.
- Call `grantMonthlyCredits` for the current period.
- Reconcile the profile cached balance with the new bucket.

### Database connection exhaustion

Check:

- Neon connection limits.
- Number of API and worker tasks.
- Long-running transactions.
- Prisma pool settings.

Actions:

- Reduce task count or connection pool size.
- Kill idle sessions in Neon.
- Review queries for missing indexes or table scans.

## Manual recovery procedures

### Requeue a failed outbox event

Only after confirming the generation state and provider state:

```sql
UPDATE "OutboxEvent"
SET status = 'PENDING', attempts = 0, "nextRunAt" = NOW(), "lockedAt" = NULL, "lockedBy" = NULL
WHERE id = '<event-id>';
```

Then let the worker dispatcher pick it up. If the provider already accepted the job,
reconcile instead of resubmitting.

### Fail and refund a generation

Prefer the application path. If you must do it manually, use a transaction:

1. Set `Generation.status = 'FAILED'`, `failureReason`, `completedAt`.
2. Insert a `REFUND` `CreditTransaction` for `creditsReserved`.
3. Restore the original bucket allocations if known.
4. Increment `Profile.credits` only if the bucket was not restored.
5. Insert an audit log.

Never partially update a generation and ledger.

### Disable outbox dispatch

Scale the worker ECS service to zero. Outbox events remain pending and resume when the
worker returns.

## Incident communication

- State impact in user terms: sign-in, generation, billing, or admin.
- Avoid exposing internal IDs or credentials.
- Provide an ETA or next update time.
- After resolution, document root cause and preventive actions.

## Post-incident review

1. Timeline in UTC.
2. User impact and duration.
3. Root cause.
4. Detection method.
5. What worked and what failed.
6. Action items with owners and dates.
7. Documentation updates.

## Related documents

- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [SECURITY.md](./SECURITY.md)
