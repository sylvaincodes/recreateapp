# Production Checklist

Use this as a go/no-go gate. Items marked **Blocker** must be resolved before any public
launch. This list reflects the current repository state, not an aspirational future state.

## Security

- [ ] **Blocker** Rotate all Neon, R2, QStash, fal.ai, and Stripe credentials that have
      appeared in tracked env files.
- [ ] **Blocker** Remove real credentials from `.env.example` and any tracked `.env` files.
- [ ] **Blocker** Confirm no secrets exist in the web bundle.
- [ ] **Blocker** Fix subscription and credit-pack controllers to use `req.profile.id`.
- [ ] **Blocker** Fix credits routes to pass `Profile.id`, not `authUserId`.
- [ ] **Blocker** Verify QStash and fal.ai webhook signature implementations against provider
      documentation.
- [ ] Enable secret scanning and dependency auditing in CI.
- [ ] Configure WAF and rate limiting in front of CloudFront and the ALB.
- [ ] Enforce email verification or explicitly accept unverified users.
- [ ] Require MFA for admin accounts.
- [ ] Add malware scanning and moderation enforcement for uploads.
- [ ] Decide whether generated outputs require signed access instead of public R2 URLs.

## Billing and credits

- [ ] **Blocker** Implement a user checkout endpoint that creates Stripe sessions.
- [ ] **Blocker** Replace placeholder `BillingPrice.providerPriceId` values with real Stripe
      Price IDs.
- [ ] **Blocker** Implement Stripe webhook side effects: subscription create/update/delete,
      invoice payment succeeded/failed, refund.
- [ ] **Blocker** Make `Profile.credits` and bucket totals consistent in every grant,
      purchase, reserve, capture, and refund path.
- [ ] **Blocker** Remove or gate direct-grant credit-purchase endpoints.
- [ ] Decide and test bucket allocation priority.
- [ ] Implement idempotent monthly grants driven by invoices.
- [ ] Add a credit reconciliation job and alert on drift.
- [ ] Test duplicate webhook delivery, dunning, cancellation, and refunds in Stripe test mode.
- [ ] Reconcile marketing pricing copy with seed values ($9.99/month, 800 credits).

## Generation pipeline

- [ ] **Blocker** Choose one execution owner: API in-process or worker durable path.
- [ ] **Blocker** Make the QStash callback URL configurable instead of `localhost:4001`.
- [ ] **Blocker** Fix webhook-triggered finalize so it uses the actual provider output URL.
- [ ] **Blocker** Make credit reservation and generation creation atomic, or add compensation.
- [ ] **Blocker** Ensure failures restore bucket allocations, not just the cached balance.
- [ ] Add a cancellation path or explicitly document that it is unsupported.
- [ ] Add dead-letter visibility and a safe replay procedure.
- [ ] Test provider timeout, ambiguity, and restart recovery.
- [ ] Confirm generated assets are stored and served correctly under load.

## Database and data

- [ ] **Blocker** Take a pre-launch backup and enable Neon point-in-time recovery.
- [ ] Review every migration and apply with `prisma migrate deploy`.
- [ ] Run seed scripts intentionally and verify plans, packs, models, and prices.
- [ ] Add indexes only after reviewing query plans for admin and generation lists.
- [ ] Define retention for generations, assets, audit logs, and webhook events.
- [ ] Document and test a restore procedure.

## Deployment

- [ ] **Blocker** Add Dockerfiles for web, API, and worker.
- [ ] **Blocker** Add an ECS/ECR deployment workflow and immutable image tags.
- [ ] **Blocker** Store secrets in AWS Secrets Manager or SSM.
- [ ] **Blocker** Give the worker a stable public HTTPS endpoint for QStash and fal.ai.
- [ ] Add a readiness endpoint that checks the database.
- [ ] Configure CloudWatch logs, metrics, and alarms.
- [ ] Configure autoscaling for web, API, and worker.
- [ ] Configure R2 bucket CORS for the production web origin.
- [ ] Configure Neon Auth trusted origins and redirect URLs.
- [ ] Register Stripe, QStash, and fal.ai webhooks.
- [ ] Document rollback and rehearse it.

## Observability

- [ ] Add request IDs and structured JSON logs.
- [ ] Alert on API 5xx rate, auth failures, worker restarts, outbox backlog, failed outbox
      events, generation failure rate, and credit drift.
- [ ] Create a dashboard for generation latency and provider error rates.
- [ ] Add synthetic checks for web, API health, sign-in, and a read-only template list.
- [ ] Define on-call ownership and escalation.

## Product

- [ ] Replace hardcoded plans and packs in the dashboard credits panel with API data.
- [ ] Fix or remove "Unlimited AI generations" and `$9/mo` marketing copy.
- [ ] Add public plan/price endpoints if the marketing site must show live pricing.
- [ ] Implement or remove free-tier daily generation claims.
- [ ] Implement or remove watermarking, queue priority, and commercial-rights claims.
- [ ] Test every published template's model, inputs, pricing, and output.
- [ ] Add empty, loading, and error states for all dashboard and admin pages.

## Testing

- [ ] **Blocker** Add worker tests for submit, poll, finalize, outbox, and refunds.
- [ ] **Blocker** Add billing webhook tests for every handled event and duplicates.
- [ ] **Blocker** Add credit ledger integration tests for reserve/capture/refund/grant.
- [ ] Add authorization tests for every admin route.
- [ ] Add an end-to-end generation test against a test provider account.
- [ ] Add a smoke test suite for deployment.
- [ ] Confirm `pnpm lint` and `pnpm build` pass in CI.

## Launch smoke test

1. Sign up, verify email, sign in.
2. Promote an admin and access every admin page.
3. Seed and verify plans, packs, models, and prices.
4. Create, preview, publish, and generate from a template.
5. Confirm status transitions and output playback.
6. Force a provider failure and confirm refund.
7. Complete a Stripe test checkout and confirm subscription and credits.
8. Send duplicate Stripe webhooks and confirm idempotency.
9. Check R2 output access and CORS.
10. Confirm logs, metrics, and alarms are visible.

## Sign-off

| Area | Owner | Date | Status |
| --- | --- | --- | --- |
| Security | | | |
| Billing | | | |
| Generation | | | |
| Database | | | |
| Deployment | | | |
| Product | | | |
| Testing | | | |

## Related documents

- [SECURITY.md](./SECURITY.md)
- [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md)
- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [TESTING.md](./TESTING.md)
