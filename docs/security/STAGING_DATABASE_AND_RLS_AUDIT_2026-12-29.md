# FPCT staging database and deployment gap audit

**Date:** 2026-12-29
**Scope:** Read-only review of the FPCT Supabase staging project and Vercel preview configuration.
**Project:** `fpct-ararat-city-church-staging` (`hbwisnsgduwnphqrmcjp`)
**Boundary:** No SQL writes, migrations, secrets decryption, environment changes, deployment, or production access.

## Executive result

**STAGING PROJECT REACHABLE / RELEASE NOT READY.** Supabase reports `ACTIVE_HEALTHY`. The migration history and schema are not aligned with the current local migration chain. The Vercel preview for the current committed HEAD is READY, but SSO protection blocks ordinary application access and no custom staging domain is attached.

## Migration and schema findings

Supabase migration history currently records `0047_operational_alert_incidents`, `0049_operational_alert_delivery_claims`, and `0050_operational_alert_provider_receipt` as applied. It does not record `0048_sermon_featured_image`.

Read-only catalog checks found:

- `app.sermons.featured_image_url` is absent.
- `sermons_featured_image_url_https_or_local_check` is absent.
- `app.operational_alert_incidents.notification_claimed_at` exists as nullable `timestamptz`.
- `app.operational_alert_incidents.last_provider_message_id` exists as nullable `text`.
- `operational_alert_provider_message_id_length` exists and is validated.
- `operational_alert_incidents_delivery_claim_idx` exists on `(notification_claimed_at, last_notified_at)` for open incidents.

Therefore staging has the 0049/0050 schema effects recorded, while 0048 is both unrecorded and absent from the catalog. Do not infer that 0048 can be skipped: the current application expects the featured-image schema. Reconcile the staging migration history and apply the missing 0048 schema only after a current data-inclusive backup/PITR point and isolated restore are proven, and after separate authorization.

The local database differs: its ledger reports 0049 and 0050 pending, while read-only catalog checks found their expected columns, validated constraint and partial index already present. This is schema-ahead-of-ledger drift. Local transactional alert database tests and the dispatcher source-contract test passed; the database test rolled back all fixtures. Do not edit the ledger or apply migrations merely to make the count look current.

## Staging RLS finding

A full non-system schema inventory (`list_tables` with all schemas) flagged three application tables in schema `app` with RLS disabled:

- `app.web_engagement_events`
- `app.automation_runs`
- `app.email_campaign_events`

No policies currently exist for these three tables. A direct privilege check found:

- `anon` and `authenticated` have no `USAGE` on schema `app` and no table privileges on these tables.
- `fpct_staging_runtime` has SELECT/INSERT/UPDATE on all three and DELETE on `web_engagement_events` (used by retention cleanup).
- Existing RLS-protected application tables use a backend-only policy for `fpct_staging_runtime`.

The current grants do not demonstrate direct anon/authenticated access, but RLS remains disabled and the Supabase table inventory emitted a critical advisory. Treat this as a security hardening blocker, not proof of a currently exploitable public endpoint. The separate Supabase security-advisor endpoint returned no lints, so its result conflicts with the table-inventory advisory.

### Candidate backend-only policy SQL (NOT EXECUTED)

This is a proposed policy shape based on the existing staging runtime pattern. Review before use; enabling RLS without policies will block the application runtime.

```sql
ALTER TABLE app.web_engagement_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY web_engagement_events_staging_runtime
  ON app.web_engagement_events FOR ALL TO fpct_staging_runtime
  USING (true) WITH CHECK (true);

ALTER TABLE app.automation_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY automation_runs_staging_runtime
  ON app.automation_runs FOR ALL TO fpct_staging_runtime
  USING (true) WITH CHECK (true);

ALTER TABLE app.email_campaign_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY email_campaign_events_staging_runtime
  ON app.email_campaign_events FOR ALL TO fpct_staging_runtime
  USING (true) WITH CHECK (true);
```

Before applying, verify each table's actual backend access paths, preserve the runtime role's least-privilege grants, then test runtime SELECT/INSERT/UPDATE and retention DELETE where required. Confirm anon/authenticated remain denied. Do not grant direct public table access.

## Vercel staging preview findings

- Vercel project: `fpct-ararat-city-church`, team `fpct1`.
- Latest READY preview for branch `staging/task-18-email-campaign-audit` points to committed HEAD `102cbcd0541dd640682b3b2f1e91302ad99ba6fe`.
- The local worktree contains 67 changed paths; those uncommitted changes are not part of that deployment.
- SSO protection is enabled with `all_except_custom_domains`.
- The only attached project domain returned is `fpct-ararat-city-church.vercel.app`; no custom domain is attached. The current preview URL is therefore still behind SSO.
- Eighteen preview environment variables are branch-scoped to `staging/task-18-email-campaign-audit`. Values were not decrypted or read. Vercel metadata flags `DATABASE_URL` and `BETTER_AUTH_SECRET` with `readable-secret`; review this classification in Vercel without exposing their values.
- Local `.env.staging.local` is absent.
- No Vercel setting, secret, domain, deployment or alias was changed.

## Backup and restore gate

The connected Supabase project tools confirmed project health and migration/catalog state, but did not provide a verifiable current data-inclusive backup/PITR timestamp or isolated restore result. R2 remains BLOCKED until an administrator supplies that evidence. No staging DDL is authorized by this audit.

## Required next actions

1. Obtain a fresh data-inclusive staging backup/PITR point and prove an isolated restore.
2. Reconcile the staging migration ledger/schema: 0048 is missing while 0049/0050 are present.
3. Provide an approved staging HTTPS custom domain, or explicitly approve a reviewed change to preview protection. Do not disable SSO by default.
4. Review and approve backend-only RLS policies for the three application tables.
5. Re-run one coordinated staging acceptance only after the above gates pass.



## Follow-up refinement - 2026-12-29

The earlier broad FOR ALL candidate for email_campaign_events is **superseded and must not be applied**. Follow-up read-only inspection found that staging's email-event table is a legacy schema, not the schema expected by local migrations 0045/0046:

- id is bigint with a sequence, not UUID.
- The table has a legacy recipient_email column and no matched_recipient_count.
- The table currently contains zero rows.
- The two missing recipient timestamp columns and three member suppression columns are not present.
- The Resend persistence function and dedicated webhook roles are absent.
- Supabase migration history has a remote 0040_email_campaign_tracking entry, but not local 0045/0046; app.schema_migrations is absent.

A staging-specific, transactional SQL reconciliation has now been prepared outside database/migrations:

- FPCT_STAGING_RLS_WEBHOOK_RECONCILIATION_2026-12-29.sql
- FPCT_STAGING_RLS_WEBHOOK_VERIFY_2026-12-29.sql
- FPCT_STAGING_RLS_WEBHOOK_RECONCILIATION_2026-12-29.md

The revised design uses exact column grants and explicit command-specific RLS policies for engagement analytics and automation history. The webhook function is owned by a separate NOLOGIN, NOSUPERUSER, NOBYPASSRLS role with narrow column grants and supporting RLS policies on event, recipient, member, and audit tables. The network-facing webhook group receives only schema USAGE and function EXECUTE; its login is provisioned separately.

The staging SQL fails closed if the legacy event table is no longer empty, if the remote app migration ledger appears, if schema assumptions drift, or if unexpected policies/role memberships are found. It retains the live bigint event key and adapts the function accordingly. It does not edit historical local migrations.

**No SQL, roles, grants, policies, functions, Vercel environment variables, migrations, or deployments were changed.** Backup/PITR and isolated-restore evidence remain required before any staging write. The Vercel environment-variable metadata check for EMAIL_WEBHOOK_DATABASE_URL could not be completed: the API returned 403 and the authorized workstation has no Vercel CLI installed. Do not infer whether that variable is present.
