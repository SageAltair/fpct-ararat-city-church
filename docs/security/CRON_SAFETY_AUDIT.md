# Scheduled jobs and cron safety audit

Date: 2026-12-24
Branch: `staging/task-17-cron-safety-audit`
Scope: local source inspection, code hardening and local PostgreSQL tests. No cron endpoint was invoked. No emails, reminders or waitlist offers were sent.

## Executive result

**LOCAL PASS / HOSTED VERIFICATION BLOCKED.** All four configured schedules map to authenticated GET routes. Cron bearer authentication is strict. Per-job PostgreSQL advisory locks prevent overlapping invocations across instances. Automation run logging fails closed instead of silently swallowing write failures. Job-level idempotency controls were verified.

## Schedule configuration

`vercel.json` uses the Vercel Schedules `schedules` map, not the legacy `crons` array. Every schedule explicitly sets `requestMethod: GET`, matching its route handler. Schedule expressions are UTC and map to Dar es Salaam time (UTC+3):

| Job | UTC schedule | Dar es Salaam time |
|---|---|---|
| Monthly church reports | 05:00 UTC on day 1 | 08:00 on day 1 |
| Visitor follow-ups | Daily 05:00 UTC | Daily 08:00 |
| Analytics retention | Daily 05:15 UTC | Daily 08:15 |
| Event waitlist | Every UTC hour at :00 | Every local hour at :00 |

Vercel Schedules are in Beta. Vercel's migration guidance warns that the first deployment can use Production credentials even from a non-production branch, and that new static schedules start active in Production. Therefore this branch must not be deployed until the linked project's existing deployment/schedule state and the Preview-vs-Production target are confirmed. No deployment was initiated in this task.

## Authentication and concurrency

- `CRON_SECRET` must be configured and at least 32 characters. Every route returns 503 when it is absent/weak and 401 for a missing or incorrect bearer token.
- Authorization requires the exact `Bearer <secret>` token. Comparison uses `timingSafeEqual`; query-string tokens and unrelated headers are not accepted.
- All four routes authenticate before acquiring a job lock.
- `withCronLock` holds a dedicated PostgreSQL client connection and an **transaction-scoped advisory lock** for the full job. Lock keys are namespaced and distinct per job. A concurrent duplicate receives 409 plus `Retry-After: 60`; a database/lock setup failure returns 503.
- The lock is acquired inside an explicit transaction with `pg_try_advisory_xact_lock`, so it remains pinned to one backend when the runtime uses transaction pooling. Different job keys remain independent. The transaction is held open until the job returns, so jobs must stay bounded and pool capacity/duration should be monitored.
- COMMIT/ROLLBACK releases the lock. If transaction cleanup fails, the connection is destroyed rather than returned to the pool. If the invocation loses its database session, PostgreSQL releases the transaction lock automatically.
- `beginAutomationRun` and `finishAutomationRun` no longer swallow failures. A job will not start if its run record cannot be created; completion must update exactly one `running` row. This prevents a successful HTTP response with missing automation history.
- Migration 0044 grants `fpct_local_app` and, when present, `fpct_staging_runtime` the required SELECT/INSERT/UPDATE rights on `app.automation_runs`. The separate staging SQL grants the staging runtime role. Neither file has been applied. A local runtime-role transaction test confirms the existing local database already permits run insertion and completion; the migration remains pending behind the historical checksum guard.

## Idempotency review

- Monthly reports claim a unique delivery key per recipient/reporting period, use provider idempotency keys, and only reclaim failed or stale pending claims.
- Visitor follow-up notifications run in a transaction and suppress duplicate notifications for the same recipient and local-day reminder.
- Waitlist promotion locks the event row and uses `FOR UPDATE ... SKIP LOCKED` on waitlist rows.
- Analytics retention deletes records older than the retention threshold; repeated cleanup is safe.
- The per-job advisory lock prevents two instances of the same scheduled job from racing. Different jobs retain independent locks and may run concurrently.

## Verification

- `pnpm test:cron-auth`: PASS for valid/invalid/missing/weak bearer secrets and exact-token behavior.
- `pnpm test:cron-config`: PASS for all four schedules, GET routes, auth-before-lock order, distinct lock keys and run tracking.
- `pnpm test:cron-lock`: PASS using independent local PostgreSQL connections. Same-job overlap is rejected; distinct jobs run independently; explicit unlock and lost-session cleanup work. Wrapper tests cover 409 overlap, successful completion, job failure, database connection failure, and destruction of a connection after an uncertain unlock.
- `pnpm test:cron-observability`: PASS. Start/completion logging failures propagate; a completion update affecting zero rows fails. A real local runtime-role transaction inserted and completed an automation run, then rolled back and confirmed no test row remained.
- `pnpm test:cron-idempotency`: PASS for report delivery keys, visitor reminder de-duplication, waitlist row locks and repeat-safe analytics cleanup.
- `pnpm typecheck`: PASS.
- Targeted ESLint for changed cron routes, lock/observability modules and cron tests: PASS.
- Next.js production build: PASS; 102 routes generated.

## Blockers and non-actions

- **BLOCKED:** Hosted `DATABASE_URL` must be confirmed as direct/session-pooling, not transaction-pooling, before deployment.
- **BLOCKED:** Staging `CRON_SECRET`, staging runtime grants, actual scheduled execution history, recipient isolation and email delivery were not verified because staging access was not used in this task.
- **BLOCKED:** Do not deploy this branch or activate schedules until Vercel project deployment history confirms that a Preview deployment cannot activate these schedules in Production. Vercel's current guidance explicitly warns about first-deployment behavior.
- Migration 0044 and the staging grant script are pending. The normal local migration runner remains blocked by historical checksum drift at 0024 and 0037. No migration was applied.
- No Vercel secrets were read or changed. No Vercel deployment, schedule creation, pause, enable or run action was performed. Production and staging remain untouched.
