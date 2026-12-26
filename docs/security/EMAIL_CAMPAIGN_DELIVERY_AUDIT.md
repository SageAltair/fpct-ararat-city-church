# Email campaign delivery and tracking audit

Date: 2026-12-24
Scope: local source and migration inspection on `staging/task-18-email-campaign-audit`. No delivery was triggered. No database migration was applied. No staging or production resource was accessed.

## Current controls confirmed

- Campaign creation is permission-gated and creates drafts only.
- Delivery requires the `email_campaigns:queue` permission and a configured provider.
- Recipient selection requires an active, non-deleted member, a linked account, verified email matching the member record, and explicit email consent with a consent timestamp.
- Each send is capped at 100 recipients.
- Per-recipient outcomes and provider message IDs are persisted; successful recipients are excluded from later retries.
- Campaign message HTML escapes the title and body.
- SMTP failures with ambiguous outcomes are conservatively marked uncertain rather than blindly retried. The existing policy test passes seven assertions.
- Current uncommitted campaign-delivery work uses a transaction-scoped advisory lock and rechecks consent before each send. This is local work only and remains uncommitted.

## Gaps and risks identified during the initial source audit

The initial findings below describe the state before the local Task 18 implementation. The final implementation status is recorded in the dated updates at the end of this report.

1. **Provider events are not integrated on this branch.** There is no Resend webhook route or signature-verification module in the current tracked tree. Recipient status therefore means provider acceptance, not confirmed delivery to the recipient's mailbox.
2. **No provider-event ledger exists in the current migration set.** There is no durable, deduplicated record of delivered, delayed, bounced, complained, opened or clicked events, and no reliable event-to-recipient reconciliation.
3. **The campaign workspace reports sends and failures, not delivery outcomes.** It cannot currently distinguish provider acceptance from delivery, bounce, complaint, open or click.
4. **No one-click unsubscribe is included in the campaign message.** Consent can be withdrawn from the member profile, but the email footer has no unsubscribe URL or List-Unsubscribe headers. This creates avoidable friction and weakens operational consent handling.
5. **Provider choice is implicit.** The current provider module prefers SMTP whenever SMTP is configured, even if Resend is also configured. That can silently disable Resend idempotency and Resend webhook tracking. Provider choice should be explicit and validated at startup.
6. **Bounce/complaint suppression is incomplete.** There is no current provider-event handler to suppress hard-bounced addresses, revoke consent on complaints, or audit those changes.
7. **No current-branch end-to-end campaign test covers provider callbacks.** The seven-assertion retry-policy unit test passes, but there is no current webhook signature, replay, duplicate-event, database-persistence or recipient-reconciliation test.

## Existing work discovered on a separate branch

The remote branch `staging/email-cron-hardening` contains an earlier Resend webhook prototype and tracking migration in commit `85eb8af`. It is not an ancestor of this Task 18 branch. Its migration is numbered `0040_email_campaign_tracking.sql`, which conflicts with this branch's already-used migration 0040 (`0040_shared_auth_rate_limits.sql`). Do not cherry-pick that commit or reuse its migration number. Port only after reviewing it against the current campaign-delivery and role/grant changes.

## Recommended implementation order

1. Make provider selection explicit (`EMAIL_PROVIDER=smtp|resend`) and fail closed when the selected provider is not fully configured.
2. Add a forward-only tracking migration using the next unused number, with provider event IDs unique, provider message ID indexes, recipient event timestamps, RLS/policies and least-privilege grants. Do not apply it while the local migration checksum gate is blocked by historical migrations 0024 and 0037.
3. Port and harden the Resend webhook: raw-body size limit, Svix signature and timestamp verification, event allowlist, unique event ID, transactional persistence, strict message/recipient matching and safe replay handling.
4. Process complaints and hard bounces into an auditable suppression/consent workflow. Do not treat an open or click as proof of consent.
5. Add one-click unsubscribe and List-Unsubscribe support, using an opaque, signed, revocable token. Unsubscribe must take effect before the next delivery attempt.
6. Add delivery outcome metrics to the workspace with clear labels: accepted, delivered, delayed, bounced, complained, opened and clicked. Do not present opens/clicks as unique people unless deduplicated and defined.
7. Add isolated tests for signature validation, stale timestamps, malformed payloads, duplicate event IDs, mismatched recipients, suppression, unsubscribe, event persistence and campaign aggregates. Then perform staging verification only after migration reconciliation, backup and secrets prerequisites are met.

## Verification evidence

- `pnpm test:campaign-delivery-policy`: PASS (7 assertions).
- `pnpm typecheck`: PASS on the current working tree.
- Targeted ESLint for campaign delivery, retry policy, PostgreSQL lock helper and relevant tests: PASS.
- `pnpm test:cron-lock`: PASS (transaction-scoped lock regression).
- No campaign send, test email, webhook request, migration, staging action or production action was performed.

## Status

- Source audit: COMPLETE.
- Current-branch Resend event tracking: IMPLEMENTED LOCALLY, PARTIALLY VERIFIED; migration and database-backed webhook integration remain pending.
- Unsubscribe and provider suppression: IMPLEMENTED LOCALLY; database-backed integration and staging verification remain incomplete.
- Staging delivery verification: BLOCKED pending migration reconciliation and approved staging prerequisites.


## Local safety hardening present in the current working tree

The current uncommitted Task 18 working tree also includes these containment controls:

- Campaign sending is disabled unless `EMAIL_CAMPAIGNS_ENABLED=true` and a provider is configured. `.env.example` sets the flag to `false`; the admin UI explains that drafts remain available while sending is disabled.
- The send endpoint bounds its options body to 1 KiB and restricts uncertain-delivery retries to the `retry_uncertain` permission. The role tests assert super-admin allow and church-admin deny.
- Campaign delivery uses a transaction-scoped PostgreSQL advisory lock, rechecks consent/membership/verified-email immediately before each send, and marks recipients skipped when eligibility changed.
- These controls reduce accidental delivery risk, but they do not replace provider webhook tracking, unsubscribe or suppression. Keep the feature flag disabled until those controls and their staging tests are complete.

These changes are uncommitted and must be preserved as-is. They have not been deployed.


## Implementation update - 2026-12-24

The following part of the recommended sequence is now implemented locally on the Task 18 working tree:

- Added `src/lib/email/resend-webhook.ts` with bounded raw-body reading, Svix HMAC verification, a five-minute replay window, event allowlisting, strict payload checks, recipient normalization and hostname-only click metadata.
- Added `POST /api/webhooks/resend`. It fails closed when the signing secret is absent, persists provider events transactionally with unique event IDs, matches message IDs and recipient addresses to campaign rows, updates recipient event timestamps, and revokes/audits consent for matched complaint events.
- Added pending migration `0045_email_campaign_tracking.sql` with recipient event timestamps, a deduplicated event ledger, RLS and insert-only runtime grants. It has not been applied.
- Added `RESEND_WEBHOOK_SECRET` to `.env.example`, a repeatable `test:resend-webhook` script, setup documentation and campaign UI metrics for accepted/delivered/delayed/bounced/complained/opened/clicked outcomes.
- Local webhook unit tests pass. The route has not yet been exercised against a database-backed isolated fixture or a real Resend callback. Unsubscribe and hard-bounce suppression are still missing, so `EMAIL_CAMPAIGNS_ENABLED` must remain `false`.

Revised status: webhook verification and event ingestion **IMPLEMENTED LOCALLY, PARTIALLY VERIFIED**; migration **PENDING**; unsubscribe/suppression **NOT IMPLEMENTED**; staging **BLOCKED**.


## Final local implementation update - 2026-12-24

- One-click unsubscribe is now implemented at `POST /api/email/unsubscribe`. A GET only displays a confirmation page; a POST must use the RFC 8058 `List-Unsubscribe=One-Click` form value before consent is withdrawn. The campaign sender adds both `List-Unsubscribe` and `List-Unsubscribe-Post` headers.
- Unsubscribe tokens are AES-256-GCM authenticated and encrypted, bound to the member ID and normalized email, and invalidated by secret rotation or email change. The unsubscribe action is transactional and audited.
- Campaign enablement now also requires a valid unsubscribe secret and public app URL. Resend selection additionally requires `RESEND_WEBHOOK_SECRET`. SMTP can be enabled with unsubscribe configured, but SMTP provides provider-acceptance evidence only, not Resend delivery-event metrics.
- Hard bounces with Resend bounce type `Permanent` are suppressed by exact email address without rewriting the member's opt-in record. Provider suppression due to a previous bounce is also recorded. Complaint events and previous-complaint suppression revoke email consent and create audit entries. A member changing email does not carry the old address's hard-bounce suppression to the new address.
- Migration 0045 now adds address-scoped suppression fields and column-level grants for the webhook's specific reads/writes. It remains pending. Do not apply until checksum reconciliation is resolved.
- PASS: `pnpm test:resend-webhook`, `pnpm test:email-unsubscribe`, `pnpm test:campaign-delivery-policy`, `pnpm test:authorization` (277 assertions), `pnpm typecheck`, targeted ESLint and `git diff --check`.
- The webhook persistence route has not been tested against an isolated database fixture or a real Resend callback. Migration 0045, Resend webhook registration, domain verification and staging runtime grants remain unverified. No email was sent and no staging/production resource was changed.

Current status: local implementation **PASS** for source-level webhook verification, unsubscribe and suppression policy; database integration **INCOMPLETE**; migration **BLOCKED** by 0024/0037 checksum reconciliation; staging **BLOCKED**. Keep `EMAIL_CAMPAIGNS_ENABLED=false`.


## 2026-12-26 local least-privilege webhook role implementation

- Added forward-only migration `0046_email_webhook_least_privilege.sql`. It creates a fixed-search-path `SECURITY DEFINER` persistence function owned by `fpct_local_migrator`. Role creation is intentionally handled separately because the migration role has no CREATEROLE privilege.
- The webhook login is deliberately separate from `fpct_local_app`. It receives EXECUTE on the persistence function and no direct table privileges on campaign recipients, members, event history or audit history. The function performs the verified event workflow atomically.
- The Resend route now uses a dedicated bounded connection pool sourced only from `EMAIL_WEBHOOK_DATABASE_URL`; it does not fall back to the general application pool.
- Local login provisioning is separate from the migration so no password is embedded in SQL or source control. The local provisioning command requires a local PostgreSQL administrator connection, refuses non-local targets and stores its generated connection string only in ignored `.env.local`. The local administrator credential is not currently available in this environment, so role provisioning and dedicated-login integration verification remain BLOCKED.
- Local database integration tests use synthetic fixtures and verify no direct table access, successful function execution, deduplication, recipient mismatch isolation, suppression, complaint consent revocation, audit writes and rollback. All fixtures are cleaned up.
- No staging or production role, secret, database, deployment or email provider was accessed. Campaign delivery remains disabled pending release verification.
