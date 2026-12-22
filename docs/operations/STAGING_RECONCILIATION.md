# FPCT Staging Reconciliation

Last inspected: 2026-12-21
Project: `fpct-ararat-city-church-staging` (`hbwisnsgduwnphqrmcjp`)

## Verified live state

- Supabase project status: ACTIVE_HEALTHY, PostgreSQL 17.12, region eu-central-1.
- Runtime login: `fpct_staging_runtime`, over TLS with certificate verification enabled.
- Runtime role is LOGIN, NOINHERIT, non-superuser, cannot create databases or roles, and does not bypass RLS.
- Application schema: 32 tables in `app`; Better Auth: 4 tables in `public`.
- RLS is enabled on all 36 app/public tables. Each currently has one permissive policy named `fpct_staging_runtime_access`, scoped to the runtime role with USING/WITH CHECK true.
- `anon` and `authenticated` have no USAGE on `app` or `public`; runtime role has USAGE but no CREATE.
- Runtime connection passed a read-only transaction and read checks on `app.members` and `app.church_settings`.
- Staging records at inspection: users 0, members 0, church settings 1, ministries 0, events 0, giving records 0, expenses 0.

## Migration-history reconciliation

The live Supabase migration ledger contains 28 entries (updated read-only inspection on 2026-12-21):

- `0000_better_auth_schema`
- `0001_church_identity_and_audit` through `0020_phase03_campaign_permissions` (20 application migrations)
- `fpct_staging_database_security_hardening`
- `fpct_restrict_better_auth_data_api_access`
- `fpct_staging_runtime_database_role`
- `fpct_staging_runtime_login_pending`
- 0028_member_notification_preferences, 0033_event_waitlist, 0034_event_waitlist_email_retry

The local repository has numbered SQL files `0001` through `0021`. Local `0021_database_security_hardening.sql` targets the local role `fpct_local_app`; it is not a source copy of the staging-specific hardening migration.

The four staging-specific migration definitions were missing from the repository. On 2026-12-18, their original SQL was recovered directly from `supabase_migrations.schema_migrations.statements` on the staging project and restored under `database/staging-migrations/` with original ledger versions and names. The four files are historical staging-only source records, not portable migrations. Their SQL was not replayed. The runtime role password remains an out-of-band secret and must never be committed.

## Historical blockers / next actions (2026-12-18; superseded by later sections)

1. No staging super-admin exists yet (public Better Auth user count is zero). The bootstrap flow explicitly asks for `staging` or `local`, loads the selected environment file, and prompts for the administrator password using secure PowerShell input. TypeScript, targeted ESLint, and the eight-role authorization suite passed after this change. Run `scripts/bootstrap-admin.ps1` locally when the administrator identity is confirmed; do not send the password through chat.
2. Supabase linter currently reports 48 unindexed foreign keys and 49 unused indexes. These are performance findings; review FK indexes against query patterns. Do not remove unused indexes on a near-empty staging database.
3. No deployment or production changes were made.

## Verification caveats

- The staging runtime role can read application data. The read-only test did not prove every write path or the full eight-role application authorization matrix.
- The four staging-only SQL definitions have now been restored from the live migration ledger. The staging runtime role could not read the protected `supabase_migrations` schema through its application credentials, so a direct automated local-vs-ledger comparison was not possible; source provenance is the privileged migration-ledger query used for recovery.
- Local `pnpm typecheck`, targeted ESLint, `git diff --check`, and `pnpm build` passed during this inspection. These are local code checks, not staging deployment/E2E verification. Supabase Storage staging integration passed; Cloudflare R2 was not selected and remains unused.

## Supabase Storage staging configuration (2026-12-18)

- The user selected Supabase Storage instead of Cloudflare R2. The existing storage adapter already supports Supabase via the server-only `SUPABASE_SECRET_KEY` (legacy `SUPABASE_SERVICE_ROLE_KEY` fallback); it keeps separate public and private buckets.
- Verified live buckets in project `hbwisnsgduwnphqrmcjp`: `fpct-public-media` (public, 50 MiB object limit) and `fpct-private-documents` (private, 25 MiB object limit). Both restrict MIME types to the configured image/audio/video/PDF allowlist. No storage RLS policies were found. Public bucket reads are intentionally public; private bucket operations must remain server-side.
- Added the staging project URL, bucket names, and server-side storage secret to the untracked/local-only `.env.staging.local`. The secret remains local and the file is ignored by Git; no credentials are committed.
- Updated `scripts/test-supabase-storage.ts` to load the environment file selected by `FPCT_ENV_FILE`. Added `pnpm test:staging:media-storage`, a dedicated wrapper that hard-selects `.env.staging.local` before importing the integration test. It is explicit and is not part of build or generic test commands.
- PASS: staging integration test completed successfully (exit code 0): upload/download in both buckets, quarantine/restore lifecycle, public/private bucket movement, and permanent deletion verified by subsequent failed reads. Test objects use UUID names and cleanup runs in a finally block.
- The staging secret key is configured locally in the ignored `.env.staging.local`. It is not present in source control or this report. No key rotation occurred.
- No production changes or deployments were made.


## Staging release QA orchestration (2026-12-18)

- Added `pnpm qa:staging:release`, implemented by `scripts/check-staging-release.ps1`. It refuses to start if `.env.staging.local` is absent.
- The workflow runs, in order: TypeScript typecheck; ESLint over `src` and `scripts` (excluding root-level temporary CJS artifacts); eight-role authorization assertions; file-signature validation; live Supabase Storage staging integration; and Next.js production-build compilation.
- PASS: the complete workflow exited 0. Typecheck, source ESLint, 79 authorization assertions across 8 roles, 10 file-signature checks, all five Supabase Storage integration checks, and Next.js build (61 generated pages/routes) passed.
- The repository-wide `pnpm lint` currently fails on five `require()` style violations in existing root-level `.tmp-*.cjs` scratch files. Those files were preserved. The release workflow therefore lints application source and maintained scripts while excluding CJS scratch artifacts; this is not a claim that repository-wide lint is clean.
- The Phase 03 integrity/runtime scripts were intentionally not added: they hardcode the local `fpct_phase03_test` database and require local fixtures, so they are not safe staging checks. Run them only in their dedicated local test environment.
- The workflow performs validation/build only. It does not deploy, migrate, seed, bootstrap an administrator, or mutate application database records. The storage integration test creates UUID-named temporary objects and removes them in its cleanup path.
- No production deployment or production database changes were made.


## Superseding authentication and release validation (2026-12-18)

This section supersedes the earlier pre-bootstrap statements above that staging had zero users and no super-admin. Those statements describe the earlier baseline only.

- Two staging super-admin accounts were subsequently created and verified: mwaigos123@gmail.com and altairsage@gmail.com. Both have super_admin role and verified email status. Passwords are not stored in this document or source files.
- Authenticated dashboard QA passed for both super-admins: /admin rendered HTTP 200 and all 16 tested protected admin routes rendered HTTP 200 for each account.
- Synthetic member-role QA passed: 13/13 permission assertions; all five member portal routes rendered; all 16 admin routes denied access; temporary synthetic user and linked member record were cleaned up.
- API/record authorization QA passed: member registry and cross-record operations denied; self-profile returned only its linked row; protected-field escalation returned 422 and a database reread confirmed no mutation; super-admin access passed; unauthenticated access returned 401. Temporary synthetic test records and account were cleaned up by the test harness.
- A separate experimental multi-role HTTP matrix was rejected and its scripts removed. It triggered Better Auth's configured 10-requests-per-60-seconds limit during sequential account sign-ins and contained incorrect expectations for some API guards. The application rate limit was not weakened. Do not use that discarded matrix as evidence.
- The repeatable pnpm qa:staging:release command now aggregates all independent checks instead of stopping after the first failure. It validates the approved staging project ID before running, loads staging environment variables into the process, and writes a timestamped report under the Windows temporary directory.
- Latest unified run: PASS. TypeScript, source ESLint, 79 static role/route authorization assertions across eight roles, 10 file-signature cases, five staging Storage lifecycle checks, Next.js build (61 routes), and git diff --check all passed. Report: C:\Users\mwaig\AppData\Local\Temp\fpct-staging-release-20261218-201446.txt.
- The unified command intentionally does not recreate users or repeat authenticated browser/API QA on every run. Those tests require secure password entry and synthetic test data; their successful results are recorded above. A future full runtime regression should be one coordinated session, not a chain of independent sign-in scripts.
- Scope remains staging/local validation only. No production deployment, production database access, migration, administrator bootstrap, or durable staging application-record mutation was performed by the unified release run.


## Finance expense receipt attachments (local implementation, 2026-12-18)

- Expense submissions now support an optional receipt attachment: PDF, JPG, PNG or WEBP, up to 10 MiB.
- The server checks the file signature, creates a random non-guessable object name and stores the bytes in the private documents bucket through the existing server-side storage adapter.
- The expense row stores only the private object filename in the existing receipt_url column. No schema migration is required.
- Receipt downloads use an authenticated endpoint that requires expenses.read and returns private, no-store responses. The public media routes do not expose expense receipts.
- If expense persistence fails after upload, the uploaded object is removed as compensation. Receipt upload is optional; expenses without a receipt continue to work.
- This is a local code implementation only. It has not been deployed and no staging or production expense records or files were created. When staging deployment is separately approved, the application must use the staging project's private bucket and staging credentials; production remains isolated.
- Verification: TypeScript passed; targeted ESLint passed; Next.js production build passed and included /api/expenses/[id]/receipt. A live authenticated upload/download against staging has not yet been performed.

## Database migration integrity improvement (local code, 2026-12-18)

- The monthly-report migration entry point previously executed migrations 0016 and 0017 directly, outside the main church migration ledger. It now delegates to the shared migration runner, so all church migrations use one advisory lock, SHA-256 checksum verification, per-migration transactions, and a single source of migration history.
- The main runner now loads the environment file selected by FPCT_ENV_FILE (default .env.local) with override semantics, preventing a pre-existing process variable from silently selecting a different database connection.
- Ledger verification now rejects missing version gaps before applying later migrations. Added pnpm db:migrate:church:status as a read-only status command.
- No migrations were applied to local, staging, or production during this code change. No database records, credentials, or deployment settings were changed.


## Local operational integrity improvements (2026-12-18)

- Created and applied local-only migration 0022_operational_integrity_constraints.sql to fpct_ararat_city_church_local after a fresh custom-format backup. Archive listing validation passed. SHA-256: 3CB65030EDC7E39D7F414CE0C687467CDB0FCC81C9108E7E4B68B4D1188543B8. Backup: C:\Dev\Builder\02-Projects\client\_fpct-phase00-backups\20261218-205100\fpct-local-pre-0022.dump.
- Added validated database checks requiring exactly one attendance attendee identity, a member link for converted visitors, approval metadata for approved/rejected/paid expenses, payment metadata for paid expenses, and verifier metadata for verified/rejected giving records. Read-only pre-migration checks found zero existing violations; all five constraints report convalidated=true.
- Event creation and editing now write their audit entries on the same PostgreSQL transaction as the event mutation. An audit failure rolls back the event change.
- Event registration administration now updates status and audit in one transaction, locks the target registration, and permits only registered -> attended or registered -> cancelled. The admin UI disables terminal-state actions.
- Local migration ledger: 23 applied, 0 pending. TypeScript, targeted ESLint, Next.js production build (61 pages/routes), and git diff --check passed.
- These changes are local-only. No staging migration, staging data mutation, production access, deployment, or production database change was performed.


## Visitor lifecycle constraint correction (local only, 2026-12-18)

- Code review found that converted visitor records may legitimately be archived while retaining their linked member. Migration 0022's initial equivalence check was too strict for this lifecycle.
- Added migration 0023 rather than editing the already-applied migration. The replacement constraint requires a member link for status=converted and permits a linked member when status=archived. Existing data validation returned zero violations; PostgreSQL reports the constraint validated.
- Fresh local pre-migration backup: C:\Dev\Builder\02-Projects\client\_fpct-phase00-backups\20261218-205506\fpct-local-pre-0023.dump. SHA-256: 5EB646D35BB6E229D06758BA719B92333A1E5A32CB333DD6BACD566E5EE624B3. pg_restore --list validation passed.
- Local migration ledger now reports 23 applied, 0 pending. Staging and production were not changed.

## Read-only migration status reconciliation (2026-12-21)

- The current repository contains 34 numbered application migrations (`0001`–`0034`). This is a source inventory only; it does not establish that all 34 are applied to staging.
- The staging environment file contains `DATABASE_URL` for the staging runtime role but no `DATABASE_MIGRATION_URL`. The runtime connection is not a DDL/migration account and must not be used to apply schema changes.
- The migration status command was updated to accept `DATABASE_URL` as a fallback only for `--status`. It now applies the same explicit TLS behavior as the application database pool: URL-level SSL parameters are removed and the configured CA bundle is supplied with `rejectUnauthorized: true`. Schema-changing modes still require `DATABASE_MIGRATION_URL`.
- PASS: `pnpm db:migrate:church:status` connected to the approved staging project using the runtime role and validated TLS. It reported that `app.schema_migrations` does not exist. The status command made no schema or data changes.
- The historical staging reconciliation above records Supabase-managed migration history in the protected `supabase_migrations` schema. The runtime role is not authorized to inspect that protected ledger. Therefore, the absence of `app.schema_migrations` does not mean staging has zero migrations; it means the application's custom ledger has not been established there.
- BLOCKED: current staging migration parity cannot be safely determined from the runtime connection. Before any staging migration or baseline operation, obtain an authorized, staging-only migration connection, compare the protected Supabase ledger and live schema with the local migration files, and resolve differences. Do not create a new ledger or run `--baseline-existing` based only on the runtime status result.
- No staging migrations, schema changes, application-record changes, or production operations were performed during this check.

## Supabase management-ledger and live-schema comparison (2026-12-21)

The Supabase management API was used for read-only inspection of the approved staging project `hbwisnsgduwnphqrmcjp`.

### Migration ledger

- The live Supabase migration ledger currently returns 28 entries: Better Auth baseline, application migrations `0001`–`0020`, four staging-specific security/runtime entries, and application migrations `0028`, `0033`, `0034`.
- The ledger does not contain application migrations `0021`–`0027` or `0029`–`0032`.
- `0021_database_security_hardening.sql` is explicitly local-role-specific (`fpct_local_app`, `fpct_local_migrator`) and must not be applied to staging. Staging uses its own `fpct_staging_runtime` role and staging-specific RLS policies.

### Live schema comparison

Read-only object inspection found:

| Migration | Live staging state |
|---|---|
| `0022`–`0023` | Five integrity constraints and the final visitor-conversion constraint are absent |
| `0024` | `finance_period_closings` and its three protection triggers are absent |
| `0025` | `attendance_sessions.ministry_activity_id` and its two indexes are absent |
| `0026` | `ministry_monthly_reports` is absent |
| `0027` | `announcements.target_mode` and `announcement_ministry_targets` plus index are absent |
| `0029` | `notifications_notification_type_check` exists but allows only `announcement`, `event`, `general`; it does not allow `ministry` as required by local source |
| `0030` | `announcements.notification_category` is absent |
| `0031` | `prayer_requests.member_response` is absent |
| `0032` | `service_requests_request_type_check` exists but does not allow `membership_correction` as required by local source |

- `0028`, `0033` and `0034` are recorded in the live ledger, and their corresponding notification-preference and event-waitlist tables/columns are present.
- Existing staging RLS policies and grants are scoped to `fpct_staging_runtime`; there is no `fpct_local_app` role. Any future staging-specific DDL must preserve this role separation and explicitly grant only the required permissions on newly created tables.
- Read-only data checks returned zero existing violations for the five integrity constraints proposed by `0022`. Relevant member, visitor, attendance, finance, announcement, prayer and service-request tables currently have no rows. This reduces the data-migration risk but does not replace backup or migration-history verification.

### Decision and next action

- **BLOCKED: do not apply the missing migrations yet.** The staging database has a mixed migration history and schema drift. Some missing migration numbers have stale constraint objects already present, and local migration SQL contains local-role-specific grants/policies that cannot be copied blindly into staging.
- Prepare a staging-specific reconciliation migration only after verifying the current deployed application commit, obtaining/confirming a recoverable staging backup, and reviewing the final SQL against the live schema. The reconciliation must preserve `fpct_staging_runtime`, enable RLS and add its policy on new tables, grant only required table privileges, and correct the two stale constraints.
- No DDL, migration, data, account or production changes were made during this inspection.

## Staging backup attempt (2026-12-21)

- A custom-format `pg_dump` of `app` and `public` was attempted against the guarded staging pooler connection with TLS certificate verification (`verify-full`).
- The staging runtime role is subject to row-level security and cannot produce a complete data dump: PostgreSQL aborted the export on `app.announcements` because the query is affected by RLS. The incomplete archive was preserved and explicitly named `fpct-staging-app-public-incomplete-RLS-blocked.dump`; it is not a valid backup and must not be used for restore.
- A separate schema-only snapshot was created and its custom archive TOC was validated. This preserves schema metadata only; it does not preserve application records or satisfy the required recoverable backup.
- **BLOCKED:** obtain a Supabase-managed backup/PITR restore point or a separately authorized staging-only database owner/migration credential for a complete backup. Do not disable RLS, use `--enable-row-security` as if it were complete, or proceed with schema DDL without recoverable backup evidence.
- The export attempts did not modify database records or schema.

## Prepared staging-only schema reconciliation (2026-12-21)

A candidate migration has been prepared at `database/staging-migrations/20261221_fpct_staging_schema_reconciliation.sql`. It consolidates the missing portions of application migrations `0022`–`0027` and `0029`–`0032` into one reviewed staging-only migration.

- It deliberately skips `0021`, which provisions local-only database roles.
- It uses the final visitor conversion invariant from `0023`, preserving a converted member link after archival.
- It repairs the two stale constraints already present in staging (`notifications_notification_type_check` and `service_requests_request_type_check`) rather than trying to add duplicate constraints.
- It adds RLS and explicit policies for `fpct_staging_runtime` on all three new tables, plus least-privilege table grants. It does not grant access to `anon` or `authenticated` and does not use `fpct_local_app`.
- Existing staging role grants were inspected read-only: the runtime role has SELECT/INSERT/UPDATE on the existing announcement, attendance, finance, ministry, notification, prayer and service-request tables; it does not have DELETE on those tables.
- The candidate was applied atomically twice to an isolated local PostgreSQL 18 validation cluster reconstructed from the staging schema-only snapshot. Supabase-specific pg_attver metadata statements were stripped only from the local restore copy because vanilla PostgreSQL does not recognize that Supabase extension metadata; the repository migration itself was tested unchanged. Both executions passed, including a second-run idempotency check. No staging SQL was executed.

### Local-clone migration verification

- PASS: all seven expected integrity/enum constraints exist and are validated in the clone.
- PASS: all four expected finance/ministry-report triggers are installed.
- PASS: all three new tables have RLS enabled and a policy scoped to fpct_staging_runtime.
- PASS: the staging role has the intended SELECT/INSERT/UPDATE/DELETE grants on the new tables; anon and authenticated have no table access.
- PASS: behavioral tests confirmed closed financial periods reject edits and block new giving records for the closed period. The test transaction was rolled back.
- PASS: the migration ran a second time without duplicate-object errors.
- The validation clone was local and isolated on loopback; it was stopped and its temporary cluster removed after testing. The staging schema and data were not modified.

### Backup status

- A schema-only custom-format snapshot exists at `C:\Dev\Builder\02-Projects\client\_fpct-phase00-backups\20261221-staging\fpct-staging-schema-pre-reconciliation.dump` and passed `pg_restore --list` validation.
- A data-inclusive `pg_dump` failed because the runtime role is constrained by RLS. The incomplete archive is preserved but is not a backup.
- No full backup/PITR restore point has been verified. **No staging migration may be applied until this is resolved.**

## Remaining external access blockers (2026-12-21)

- The connected Supabase tools can inspect project metadata, migration history, schema and read-only SQL, but expose no action to list/download database backups or verify a restore point. The official Supabase path is Project Dashboard -> Database -> Backups. Daily backups are automatic on Pro/Team/Enterprise; Free projects do not receive automatic daily backups. The project plan and actual available restore points have not been verified.
- The Vercel deployment lookup for the approved project/preview branch returned HTTP 403 Forbidden. The connected Vercel identity cannot currently read deployment metadata, so the deployed application commit remains unverified. No deployment was created or changed.
- These are external access/entitlement blockers, not application code failures. Do not apply the candidate migration until the backup/restore point and deployed commit are verified.


## Superseding staging state verification (2026-12-23)

This section supersedes the 2026-12-21 decision that the reconciliation was only prepared. The approved staging project was re-inspected through the Supabase management API after the reconciliation and public-settings migrations were applied.

### Migration ledger and live schema

- PASS: staging project `hbwisnsgduwnphqrmcjp` is `ACTIVE_HEALTHY` on PostgreSQL 17.12.
- PASS: the live Supabase migration ledger records `fpct_staging_schema_reconciliation_20261221`, `0035_expand_public_church_settings`, and `0036_member_hard_delete_restriction`.
- `0021_database_security_hardening.sql` remains intentionally excluded because it creates local-only roles. Staging uses its separately recorded runtime-role and RLS hardening migrations.
- PASS: the reconciled effects of application migrations `0022`–`0027` and `0029`–`0032` are present in the live schema. The seven expected integrity/enum constraints are validated; the finance/report triggers are installed.
- PASS: `0035` added all 12 public church settings columns. Existing identity/settings rows were preserved; no unconfirmed service schedule values were inserted.
- PASS: current schema contains 37 `app` tables and 4 Better Auth `public` tables. RLS is enabled on all 41 tables. The three reconciliation-created tables have policies scoped to `fpct_staging_runtime`; no SELECT access to those tables is granted to `anon` or `authenticated`.

### Runtime privilege hardening

- Review found that `fpct_staging_runtime` had a direct DELETE grant on `app.members`, although application member removal is implemented as archival and no application route issues a hard DELETE against that table.
- Added and applied `0036_member_hard_delete_restriction` to staging. It conditionally revokes DELETE on `app.members` from the local and staging runtime roles, without changing unrelated grants.
- PASS: live privilege check confirms `fpct_staging_runtime` cannot DELETE `app.members` and can still UPDATE member records for archival. Required DELETE privileges on `app.media_assets` and `app.announcement_ministry_targets` remain available. Better Auth table privileges were not changed.
- PASS: Supabase security and health checks report no issues at the queried severities; performance checks report no warning-level issues.
- PASS: storage buckets are correctly separated: `fpct-public-media` is public and `fpct-private-documents` is private. Their configured MIME allowlists and size limits were read-only inspected.

### Backup and deployment boundaries

- The staging application-scope custom-format backup at `C:\\Dev\\Builder\\02-Projects\\client\\_fpct-phase00-backups\\20261221-staging\\fpct-staging-restorable-app-public.dump` has a matching SHA-256 manifest, passed archive listing, and passed isolated restore validation. It covers `app` and `public` database schemas, not a complete Supabase platform snapshot or Storage object backup.
- Preview deployment `be0ceef` was previously verified READY with `/api/health` returning HTTP 200 and the database connected. Production remains untouched.
- No Production deployment, database migration, privilege change, storage change, or credential change was made.

### Remaining Release 1.0 verification

- Invitation redemption: email delivery callback and audit events exist, but mailbox receipt, password setup, and first member sign-in still require recipient-side verification.
- Media recovery: storage primitives and code paths exist, but authenticated staging API/UI E2E for both referenced-file restore and orphan deletion remains unverified.
- Cron: missing/wrong-secret rejection and unauthenticated Preview 401 behavior pass; a real authorized staging cron invocation and resulting job effects remain unverified.
- Email campaigns: provider failure/retry, delivery tracking, duplicate prevention, and audit behavior passed using a fake sender. Real staging provider delivery and mailbox receipt remain unverified.
- Full browser-based bilingual admin regression and final release sign-off remain incomplete. Do not approve Release 1.0 until these are closed.
