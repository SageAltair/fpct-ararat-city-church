# FPCT staging RLS and Resend webhook reconciliation

**Date:** 2026-12-29
**Status:** STAGING DDL APPLIED AND VERIFIED; RESEND LOGIN NOT PROVISIONED
**Project:** fpct-ararat-city-church-staging (hbwisnsgduwnphqrmcjp)
**Target:** app.web_engagement_events, app.automation_runs, app.email_campaign_events
**Boundary:** Staging project only. Reviewed SQL transaction applied and verified. No production changes, Vercel environment changes, deployment, commit or push.

## Executive result

Before this execution, the three target tables had RLS disabled. The initial blanket ALL policy proposal for email_campaign_events was withdrawn. The scoped replacement is now applied and verified. If Resend is enabled, its webhook must use a dedicated, execute-only login and a constrained SECURITY DEFINER owner with column-scoped table grants and its own RLS policies. It must not share the general application runtime role.

A staging-specific SQL reconciliation was applied outside database/migrations. This is intentional: the remote Supabase migration history and legacy email-event schema do not match the local migration files. Running local migrations 0045/0046 verbatim against staging is unsafe.

## Pre-apply staging facts (captured 2026-12-29)

### Project and migration history

- Supabase project reports ACTIVE_HEALTHY.
- Remote migration history contains 0040_email_campaign_tracking (version 20261223221110), 0047_operational_alert_incidents, 0049_operational_alert_delivery_claims, and 0050_operational_alert_provider_receipt.
- Remote history does not contain local migration names 0045_email_campaign_tracking.sql or 0046_email_webhook_least_privilege.sql.
- app.schema_migrations does not exist in staging. Do not run the local scripts/migrate-church.ts runner against this database or assume its local 48-row ledger exists remotely.
- Staging's remote 0040_email_campaign_tracking schema is a legacy variant, not the current local 0045/0046 postcondition.

### Three target tables before apply

| Table | RLS | Current runtime table grants | Applied runtime access |
|---|---:|---|---|
| web_engagement_events | Disabled | SELECT, INSERT, UPDATE, DELETE | SELECT needed columns, INSERT needed columns, DELETE for 180-day retention; no UPDATE |
| automation_runs | Disabled | SELECT, INSERT, UPDATE | SELECT needed columns, INSERT key/status, UPDATE completion fields; no DELETE |
| email_campaign_events | Disabled | SELECT, INSERT, UPDATE | No direct runtime access; webhook function only |

All three tables are owned by postgres. anon and authenticated have no USAGE on schema app and no table grants. This is not evidence of confirmed public exposure, but disabled RLS is still a security-hardening defect.

### Email schema drift that blocks direct use of local 0045/0046

At pre-apply inspection, the live staging email_campaign_events table had:

- id bigint backed by app.email_campaign_events_id_seq, not UUID.
- A legacy nullable recipient_email column.
- A unique constraint on provider_event_id.
- No matched_recipient_count column.
- No rows at the time of inspection (count = 0).
- No app.persist_resend_campaign_event(...) function.

The live email_campaign_recipients table already has delivered_at, delivery_delayed_at, bounced_at, complained_at, opened_at, and clicked_at, but lacks failed_at and suppressed_at.

The live members table lacks email_delivery_suppressed_at, email_delivery_suppressed_email, and email_delivery_suppression_reason.

The email_campaign_recipients_provider_idx index already exists.

The existing RLS-protected dependencies email_campaign_recipients, members, and audit_log have RLS enabled and an existing fpct_staging_runtime_access policy. Their current policy remains for the application runtime; the proposal adds a separate constrained function-owner policy.

## Applied design

### 1. web_engagement_events

Enable RLS with three explicit policies for fpct_staging_runtime: SELECT, INSERT, DELETE. Grant SELECT only on event_type, page_path, target_path, visitor_hash, created_at; INSERT only on the four inserted fields; DELETE for retention cleanup; and USAGE on the serial sequence. Remove UPDATE and all other runtime table privileges.

This matches the observed code paths: event ingestion, analytics reads, and 180-day retention cleanup.

### 2. automation_runs

Enable RLS with SELECT, INSERT, and UPDATE policies for fpct_staging_runtime. Restrict grants to:
- SELECT: id, automation_key, status, started_at, completed_at, result, error.
- INSERT: automation_key, status.
- UPDATE: status, completed_at, result, error.

No DELETE. This supports beginAutomationRun, finishAutomationRun, and getAutomationHistory without allowing the runtime to rewrite the run key/start time or delete history.

### 3. email_campaign_events and webhook dependencies

Enable RLS on the event table, with no policy or direct table grant for fpct_staging_runtime or the network login.

The proposed design separates three roles:

| Role | Login | Purpose |
|---|---:|---|
| fpct_email_webhook_owner | No | Owns the security-definer function; has only column-scoped access and narrowly scoped RLS policies |
| fpct_email_webhook | No | Network-facing capability group; receives schema USAGE and function EXECUTE only |
| fpct_email_webhook_login | Yes | Dedicated database login; inherits only fpct_email_webhook |

The function owner is explicitly not a superuser and does not have BYPASSRLS. Its RLS policies and column grants cover only:
- Read/lock campaign recipient rows with a non-null provider message ID and update delivery timestamp fields.
- Read/update only members linked to a recipient row with a non-null provider message ID.
- Insert only the two allowlisted member email-suppression/consent audit actions, with a NULL actor and resource=member.
- Insert the privacy-minimized event record and read only its ID/provider event ID for idempotency.

The webhook group itself receives no table grants. The function owner cannot log in, inherit another role, or bypass row security. Its recipient policy is restricted to rows with a provider message ID; its member policy is restricted to members linked to those sent-recipient rows; and its audit policy permits only the two expected member suppression/consent actions.

The webhook group receives no direct privileges on email_campaign_events, email_campaign_recipients, members, or audit_log. It receives EXECUTE on app.persist_resend_campaign_event(...) only. The function has a fixed search path and validates provider IDs, event types, timestamps, recipient email and suppression combinations.

### 4. Legacy email-event table reconciliation

Local migration 0045 assumes a UUID event ID and matched_recipient_count; staging has a bigint ID and legacy recipient_email. The applied staging SQL therefore:
- Keeps the existing bigint primary key and sequence.
- Adds matched_recipient_count.
- Adds the two missing recipient timestamp columns and three member suppression columns/check constraint.
- Removes the unused legacy recipient_email column only if the table is still empty at apply time. If any row exists, it aborts and requires a separate data-preserving conversion plan.
- Creates the current function with a bigint internal RETURNING variable, matching the live staging table.

This is a staging-specific forward reconciliation, not an edit to historical local migration files. Do not rename or rewrite local migrations 0045/0046.

## Execution artifacts

1. docs/security/FPCT_STAGING_RLS_WEBHOOK_RECONCILIATION_2026-12-29.sql
   Transactional staging SQL applied once to the staging project. It includes preflight checks and fails closed on schema drift, unexpected policies, non-empty legacy event history, or unsafe runtime role attributes. Do not rerun blindly: the legacy recipient_email column has now been removed.

2. docs/security/FPCT_STAGING_RLS_WEBHOOK_RECONCILIATION_2026-12-29.md
   This execution record and remaining rollout notes.

Both files are deliberately outside database/migrations so the app migration runner cannot pick up the candidate accidentally.

## Original rollout gates (historical)
The original conservative plan required a full Supabase backup/PITR point and an isolated project restore. A full project-level backup was not available. The executed change instead used the verified partial `app`/`public` archive, a fresh live catalog preflight, an isolated PostgreSQL restore with fixtures reconciled to the current live schema, and a transactional SQL change that did not rewrite application rows. This is a narrower rollback baseline, not a full Supabase disaster-recovery backup. The actual applied scope and limitations are recorded below.

1. Obtain a fresh, data-inclusive backup/PITR point for staging.
2. Restore that point into an isolated project and verify the restored project, schema, key tables, and sample row counts. Review any additional Supabase project cost before creating the clone.
3. Re-run the read-only preflight against both the live project and isolated restore. Confirm the legacy email-event table remains empty before the proposed PII column drop.
4. Review the SQL candidate and separately authorize staging DDL/role changes.
5. Apply only to staging through the reviewed Supabase SQL Editor path. Do not run the local app migration runner against this divergent staging database.
6. Provision fpct_email_webhook_login separately with a newly generated password. Use this SQL shape in the staging SQL Editor, replacing the placeholder locally and never sharing the generated secret:

   CREATE ROLE fpct_email_webhook_login LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3 PASSWORD '<GENERATE_A_UNIQUE_RANDOM_SECRET>';
   GRANT fpct_email_webhook TO fpct_email_webhook_login WITH INHERIT TRUE, SET FALSE;

   If the login already exists, review its attributes and memberships before using ALTER ROLE to rotate its password. Grant only fpct_email_webhook. Do not store the password in source control, this SQL file, chat, or the general application DB URL.
7. Set EMAIL_WEBHOOK_DATABASE_URL in the correct Vercel preview environment. The application code returns HTTP 503 when this variable is absent. Do not change preview SSO or production environment settings as part of this work.

## Deferred Resend end-to-end verification

These checks are deferred until Resend is enabled on the staging branch. The current branch is configured for SMTP and has no RESEND_WEBHOOK_SECRET or EMAIL_WEBHOOK_DATABASE_URL. When Resend is enabled, provision the dedicated login and verify signed delivery, duplicate idempotency, mismatched-recipient isolation, bounce suppression, complaint consent revocation, provider suppression, transaction rollback, and direct-access denial.
The existing scripts/test-resend-webhook-db.ts is deliberately local-only and refuses non-local connection URLs. Preserve that guard. Do not repurpose it to write fixtures to staging; add a separately reviewed staging smoke test if needed.

## Execution record (2026-12-29)

### Applied to staging

- The transactional reconciliation SQL was applied to project `hbwisnsgduwnphqrmcjp` as `postgres` after the live preflight and isolated-restore validation.
- RLS is enabled on `app.web_engagement_events`, `app.automation_runs`, and `app.email_campaign_events`.
- Runtime grants are column-scoped for analytics and automation. Runtime UPDATE on engagement events, UPDATE of automation keys, DELETE of automation runs, and all direct event-table access are denied.
- The separate `fpct_email_webhook_owner` and `fpct_email_webhook` roles exist. The function owner is NOLOGIN, non-superuser, NOINHERIT, and NOBYPASSRLS. The network group has EXECUTE on the function only.
- `app.persist_resend_campaign_event(...)` exists as SECURITY DEFINER under the constrained owner.
- The empty legacy `recipient_email` column was removed from `app.email_campaign_events`. The table had zero rows at preflight and still has zero rows.
- `anon` and `authenticated` still have no USAGE on schema `app`.

### Verification evidence

- PASS: Candidate SQL applied successfully to the isolated restore after the local fixture was reconciled to the current staging catalog.
- PASS: The read-only verification SQL confirmed RLS, policies, least-privilege runtime grants, function ownership, and public-role denial on staging.
- PASS: A live staging function smoke test exercised the duplicate-event path inside a rolled-back transaction.
- PASS: Runtime-role smoke test inserted one valid analytics event and created/completed an automation run inside a rolled-back transaction. Follow-up counts confirmed zero test rows remained.
- PASS: Live staging table counts after apply: `web_engagement_events` = 1, `automation_runs` = 0, `email_campaign_events` = 0. The pre-existing engagement row was preserved.

### Backup limitation

- The existing December 23 archive is a partial `app`/`public` export, not a full Supabase backup. It restored and verified 41 tables and 121 rows in an isolated PostgreSQL instance.
- That archive predates `web_engagement_events`, `automation_runs`, and `email_campaign_events`; those tables were not included. No rows were changed in the first two tables. The email-event table was empty before its legacy PII column was removed.
- The changes were limited to RLS, policies, grants, additive columns/constraints/indexes, role/function creation, and removal of the empty legacy column. No application data rows were deleted or rewritten.
- Supabase-managed schemas, Storage object bytes, and project-level settings remain outside the partial archive.

### Resend integration is not active yet

- The current Vercel preview branch `staging/task-18-email-campaign-audit` has `EMAIL_PROVIDER=smtp`.
- No `RESEND_WEBHOOK_SECRET` or `EMAIL_WEBHOOK_DATABASE_URL` is configured on that branch.
- The deployed `/api/webhooks/resend` route intentionally returns HTTP 503 while `RESEND_WEBHOOK_SECRET` is absent. Therefore the database function and security boundary are ready, but a live Resend webhook is not operational and must not be described as tested end-to-end.
- No webhook LOGIN role was created, no new Vercel secret was written, and no preview redeployment was triggered. This avoids provisioning an unused Resend connection while the active provider is SMTP.
- If the project switches to Resend, provision the dedicated login, configure the provider signing secret and `EMAIL_WEBHOOK_DATABASE_URL` on the staging preview branch, redeploy that preview, and run signed delivery/idempotency/suppression tests.

### Change boundary

- PASS: Staging database security DDL applied and verified.
- BLOCKED / NOT REQUIRED BY CURRENT SMTP CONFIG: Dedicated Resend LOGIN and signed webhook end-to-end test.
- NOT DONE: No production changes, no local migration runner, no Vercel env changes, no deployment, no commit, and no push.