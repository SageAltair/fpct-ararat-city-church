# Email campaign safety and delivery audit

Date: 2026-12-24  
Branch: `staging/task-18-email-campaign-audit`  
Scope: local source hardening and isolated/local tests. No campaign send route was invoked and no live email was sent.

## Result

**LOCAL PASS / RELEASE BLOCKED.** Campaign retry handling, consent checks, concurrency, failure classification and release gating are hardened. Campaign drafts remain available to authorized administrators, but actual campaign sending is disabled by default. The missing Resend webhook and one-click unsubscribe workflow are still release blockers.

## Changes implemented

1. **Default-off campaign delivery.** `EMAIL_CAMPAIGNS_ENABLED=false` is the example configuration. The admin workspace and API require both an explicitly enabled flag and a configured SMTP/Resend provider. The send route returns 503 while the flag is off. This is intentional until webhook tracking and unsubscribe are implemented and verified.
2. **Campaign concurrency.** A campaign now uses a transaction-scoped PostgreSQL advisory lock in a dedicated transaction. The business connection is released during provider calls, then reacquired for final totals. This avoids session-level advisory-lock assumptions and reduces pool occupancy while a batch is being sent.
3. **Uncertain retry privilege.** `email_campaigns.retry_uncertain` is granted to `super_admin` only. A church administrator may queue a normal campaign but cannot authorize a retry when SMTP acceptance is uncertain. The API independently enforces this and limits the options body to 1 KiB.
4. **Consent at send time.** After selecting a batch, each recipient is rechecked immediately before provider invocation for active membership, current consent, verified linked account and unchanged email address. Recipients who no longer qualify are skipped, recorded separately from delivery failures, and are not counted as provider attempts.
5. **SMTP ambiguity.** Explicit SMTP 4xx/5xx responses are treated as rejected and safe to retry after correction. 2xx/3xx or malformed responses are treated as ambiguous; non-idempotent sends are not automatically retried.
6. **Reporting.** Campaign summaries now distinguish sent, failed, skipped and uncertain recipients. The skipped count is not included in failed or provider-attempt totals.

## Important missing functionality identified in the initial audit

The blocker list below is a historical snapshot and is superseded by the final Task 18 status addendum at the end of this report.

A webhook prototype exists on the separate `staging/email-cron-hardening` branch, but its migration number `0040` conflicts with this branch's `0040_shared_auth_rate_limits.sql`. Do not cherry-pick that branch wholesale or reuse the migration number. Review and port only the relevant webhook implementation, then add a new forward-only migration.

- **BLOCKED:** No Resend webhook endpoint exists yet. There is no Svix/Resend signature verification, webhook event idempotency, or delivered/opened/clicked/bounced/complained event ingestion.
- **BLOCKED:** Campaign emails have no one-click unsubscribe endpoint, signed unsubscribe token, `List-Unsubscribe` header or `List-Unsubscribe-Post` header. Member-profile consent controls alone are not a complete email-footer/one-click unsubscribe workflow.
- **BLOCKED:** Staging `RESEND_WEBHOOK_SECRET`, sender-domain verification, bounce/complaint suppression and real delivery events were not verified. No staging secrets were read or changed.
- Do not set `EMAIL_CAMPAIGNS_ENABLED=true` until webhook signature verification, event persistence, unsubscribe and suppression flows pass staging tests and the sender domain is verified.

## Verification

- `pnpm run test:authorization`: PASS. `super_admin` can retry uncertain deliveries; `church_admin` cannot.
- `pnpm run test:campaign-delivery-policy`: PASS for SMTP ambiguity, default-off gate, transaction-pooler lock contract, consent recheck, skipped reporting and bounded privileged retry.
- `pnpm run test:cron-lock`: PASS after the shared PostgreSQL transaction-lock helper refactor.
- `pnpm exec tsx scripts/test-email-integration.ts`: PASS. Local runtime-role schema/consent checks ran in a rollback-only transaction; no email provider was called.
- TypeScript, targeted ESLint and Next.js production build: PASS.
- The live provider test `scripts/test-email-delivery.ts` was deliberately not run because it sends a real email.

## Non-actions

- No campaign was sent, queued or retried.
- No Resend/SMTP secret was read or changed.
- No staging or production database was modified; no migration was added or applied.
- No Vercel deployment was initiated. Production remains untouched.


## Addendum - Resend tracking implementation update, 2026-12-24

The earlier statement that no webhook endpoint exists is superseded by the current local Task 18 worktree:

- Added `POST /api/webhooks/resend`, Svix signature verification with a five-minute replay window, a 256 KiB streamed body limit, strict event allowlisting, and unique event-ID deduplication.
- Added pending migration `0045_email_campaign_tracking.sql`; it adds recipient event timestamps and an RLS-protected event ledger with insert-only runtime grants. It has **not** been applied.
- Added accepted/delivered/delayed/bounced/complained/opened/clicked counters to campaign summaries.
- `pnpm test:resend-webhook` passes. The route is included in the successful 103-route Next.js production build.
- Local database consent/runtime-role integration test passes against `127.0.0.1/fpct_ararat_city_church_local` and rolls back its fixture.

Still BLOCKED: one-click unsubscribe and List-Unsubscribe headers, hard-bounce suppression, live Resend webhook registration/verification, database-backed webhook event persistence test, migration application and staging delivery verification. Keep `EMAIL_CAMPAIGNS_ENABLED=false`. No campaign was sent and no staging or production resource was touched.


## Final Task 18 status - 2026-12-24

The previously listed webhook and unsubscribe blockers are now implemented in the local working tree:

- Resend webhook route with Svix signature verification, bounded raw body, five-minute timestamp window, allowlisted events, transactional persistence and provider event ID deduplication.
- One-click unsubscribe confirmation/action with opaque authenticated member/email-bound token, transactional consent withdrawal, audit entry and RFC 8058 List-Unsubscribe headers.
- Permanent-bounce and provider-bounce suppression is address-scoped and blocks future sends without falsifying the member's original opt-in. Complaints and previous-complaint suppression revoke consent and are audited.
- Campaign gate requires explicit enablement, configured provider, unsubscribe secret/public origin and Resend webhook secret when Resend is selected.
- Local focused tests, 277 role assertions, TypeScript, targeted ESLint and diff checks PASS. A Next.js production build is being re-run after the final suppression changes.

Remaining release blockers: migration 0045 is pending because the historical migration checksum gate remains blocked by 0024/0037; database-backed webhook route testing, live Resend callback registration, sender-domain verification, staging runtime grants and end-to-end delivery evidence are not complete. SMTP sends can only report provider acceptance; Resend is required for provider event tracking. Campaign flag remains false. No email, staging or production resource was touched.


## Database-backed webhook persistence verification - 2026-12-24

The webhook persistence transaction was extracted into `src/lib/email/persist-resend-event.ts` so the production route and isolated database test execute the same persistence implementation. The route continues to use the fixed `app` schema. The test passes `pg_temp`, which is accepted only as a validated schema identifier and exists only for the lifetime of its dedicated PostgreSQL connection.

- The local runtime account cannot create databases or persistent schemas, and `app.email_campaign_events` is absent because migration 0045 remains unapplied. It does have PostgreSQL TEMP privilege.
- `pnpm test:resend-webhook:db`: PASS against connection-local temporary PostgreSQL tables. Verified event insert, duplicate-event idempotency, recipient mismatch isolation, permanent-bounce suppression without changing consent, transient-bounce non-suppression, complaint consent revocation and audit, previous-complaint suppression, previous-bounce suppression, and rejection of an unsafe schema identifier.
- All temporary tables were created on one dedicated connection and are removed automatically when it is released. No persistent schema, migration ledger, church member, campaign recipient, staging or production data was changed.
- `pnpm test:resend-webhook`, `pnpm test:email-unsubscribe`, `pnpm test:campaign-delivery-policy`, `pnpm test:email-integration`, `pnpm test:authorization` (277 assertions), `pnpm test:migration-checksum`, TypeScript, targeted ESLint, `git diff --check` and Next.js production build (104 routes): PASS.
- This is a database-backed test of the exact extracted persistence function, not a deployed-route or migration-0045 test against the real `app` schema. Migration 0045, live Resend callback registration, sender-domain verification, staging grants and end-to-end staging delivery remain BLOCKED. Campaign sending remains disabled by default. No email was sent and no staging or production operation was performed.
- Additional rollback assertion: an intentionally rejected audit insert after the event and consent updates proves the entire transaction rolls back atomically; the event row is absent and the member's original consent remains true. This test also uses only `pg_temp` tables.
