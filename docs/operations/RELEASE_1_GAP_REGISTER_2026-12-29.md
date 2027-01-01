# FPCT Release 1.0 - consolidated gap register

**Updated:** 2026-12-29\
**Repository:** `C:\Dev\Builder\02-Projects\client\fpct-ararat-city-church`\
**Branch inspected:** `staging/task-18-email-campaign-audit`\
**HEAD inspected:** `102cbcd`\
**Working tree at initial inspection:** 62 changed paths. This register and the 0048 proposal were added afterward. Existing work was preserved.\
**Environment boundary:** local work only. No production access, deployment, commit, push, migration execution, or staging mutation.

## Executive status

FPCT is not waiting for the application to be built from zero. The repository already contains the main public website, authentication/RBAC, member portal, church administration, attendance, visitors, ministries, events, pastoral care, finance, publishing, communications, reports, church settings, audit and operational alert modules.

The remaining work is a mixture of release-critical external prerequisites, one newly discovered local migration-history mismatch, policy/leadership decisions, and a smaller number of local implementation refinements. A code module existing is not proof that its hosted workflow is ready.

**Pagination is no longer an active implementation stream.** The 2026-12-27/28 evidence records database and authenticated-browser PASS for the major admin and member pagination workflows, plus responsive coverage. Do not reopen those tests unless a real regression is reported or found in the single final acceptance pass.

## Release blockers, in execution order

| ID | Priority | Current state | What is actually missing | Dependency / owner | Next action |
|---|---|---|---|---|---|
| R1 | P0 | PASS (LOCAL) | The explicitly approved 0024/0048 fail-closed catalog attestations pass. Local migration ledger now reports 50 applied / 0 pending after 0049 and 0050 were applied locally. The exact historical SQL limitation for 0024/0048 remains documented; no ledger checksum was rewritten. Staging migration parity remains a separate R2/R3 gate. | Repository/database owner | Keep the attestation approval process-scoped. Do not confuse local migration completion with staging migration parity. |
| R2 | P0 | INCOMPLETE / RECOVERY GAP | The 2026-12-23 archive is a partial app/public dump, not a full Supabase backup; it predates the three target alert/event tables and excludes managed schemas and Storage object bytes. A narrow staging RLS/webhook reconciliation was applied and verified on 2026-12-29 using that partial archive plus an isolated PostgreSQL restore. The security runbook records the exact scope and limitation. This does not certify full-project recovery, current deployed commit or storage-object recovery. | Supabase project administrator | Obtain a fresh complete data-inclusive backup/PITR point and perform an isolated restore including required schemas; verify Storage object recovery separately. No further staging DDL until this gate is met. |
| R3 | P0 | BLOCKED (DOMAIN ACCESS) | The latest Vercel preview is READY for the current committed branch HEAD `102cbcd0541dd640682b3b2f1e91302ad99ba6fe`. The project has only `fpct-ararat-city-church.vercel.app`; Vercel SSO protection is enabled for all deployments except custom domains. The connected Vercel account/team has no registered domains, so ordinary public HTTPS invitation links and authenticated browser acceptance remain blocked. Uncommitted local changes are not part of that deployment. | Vercel/domain administrator | Attach a church-owned public HTTPS domain to the staging project, configure branch-scoped canonical auth URLs, and deploy the reviewed branch. No domain purchase or DNS changes were made. |
| R4 | P0 | INCOMPLETE | Public downloadable content rights are not fully evidenced. Ten quarantined files still need rights review; church-logo ownership and current staging media inventory need confirmation. | Church leadership/content rights owner | Obtain written rights evidence or keep each item unpublished. Confirm logo ownership and inspect staging inventory. |
| R5 | P1 | INCOMPLETE | Public Swahili/English content alignment and human Swahili sign-off. Automated locale routes and encoding checks already exist. | Human Swahili reviewer / church leadership | Review the real public pages and approve wording; do not spend another cycle rebuilding locale routing. |
| R6 | P1 | INCOMPLETE | Final public accessibility sign-off, especially manual screen-reader/assistive-technology use and remaining contrast cases. Automated and browser responsive/keyboard/zoom checks already have substantial PASS evidence. | Human tester with assistive technology | Perform one focused manual review and record findings. Fix actual defects only. |
| R7 | P1 | BLOCKED BY CHURCH INPUT | The public visitor journey still needs verified gathering time/address, an approved privacy/consent notice, and a named follow-up owner before anonymous contact/prayer forms can safely be exposed. | Pastor/church administrator and privacy-policy reviewer | Supply approved service details, privacy wording/retention policy and follow-up responsibility. Then implement the public submission journey with abuse controls and audit trail. |
| R8 | P1 | INCOMPLETE / POLICY-GATED | Privacy/retention policy, privileged-staff MFA and final CSP strategy are not fully delivered. Rate limits, bounded request bodies, security headers and API access hardening are implemented locally. | Church leadership/legal reviewer plus database owner | Approve data categories/retention and MFA recovery policy; resolve migration safety before schema-dependent MFA rollout. Implement/test CSP nonce/report-only rollout as a separate bounded change. |
| R9 | P1 | INCOMPLETE / LEADERSHIP-GATED | Role-scope acceptance and finance separation-of-duties need real staging evidence and a decision that at least three distinct authorized people can submit, approve and pay expenses. | Church leadership/treasurer | Confirm staffing/delegation; then run one synthetic expense journey on staging after R1-R3. Do not weaken the three-person rule. |
| R10 | P1 | BLOCKED BY R1-R3 | Invitation and member account lifecycle code is implemented locally, but real HTTPS invitation, password setup, verification and first sign-in are not proven on staging. | Vercel/domain administrator and staging QA owner | After R1-R3, configure canonical staging URL and run one synthetic invitation lifecycle. |
| R11 | P1 | BLOCKED BY R1-R3 | Event abuse controls are implemented locally, but migration 0042, hosted cron and cancellation/waitlist notification behavior are not proven against the current staging build. | Database/deployment owner | After R1-R3, reconcile migration 0042 and verify one controlled registration/waitlist/cancellation journey. |
| R12 | P1 | BLOCKED BY R1-R3 / PROVIDER SETUP | Finance receipt upload/download, complete expense approval/payment/reconciliation and real report delivery need hosted evidence. Resend webhook, unsubscribe, bounce suppression and campaign safety code exist locally; migration 0045, sender-domain/webhook configuration and actual delivery remain incomplete. Campaign sending stays disabled. | Database/deployment owner, Resend administrator, treasurer | Configure provider and staging secrets only after R1-R3; run controlled test-address delivery and a synthetic finance workflow. Never send to real congregants during QA. |
| R13 | P2 | INCOMPLETE | Role-specific dashboards are implemented, but final task usefulness and role boundaries need one coordinated role-based acceptance run. | Church admin and representative staff | Review as part of final acceptance; do not create another dashboard redesign loop without observed task failures. |
| R14 | P2 | PASS (TOKEN SWEEP) | Source inventory found zero raw hex color literals or arbitrary hex Tailwind color utilities across `src` TypeScript, TSX and CSS. Key admin/member light-dark visual acceptance is already recorded as PASS. Do not restart the semantic-token migration without a concrete regression; broader final design consistency review belongs in coordinated acceptance. | Product/design owner | Keep existing token system. Fix only observed visual defects; do not reopen accepted screens. |
| R15 | P2 | NEAR COMPLETE | Pagination implementation and most local database/browser/responsive checks are complete. P2.3 page-state failure injection is substantially covered. The remaining explicit gate is manual assistive-technology verification of status/error announcements. | Human tester with screen reader | One focused review; no more pagination test batches. |
| R16 | P2 | PASS (STAGING SMTP) | Staging SMTP provider acceptance is verified with a persisted provider receipt. Supabase pg_cron + pg_net runs the authenticated five-minute dispatcher; two scheduled runs succeeded, including one accepted alert. Local 2026-12-30 authenticated browser QA also passed super-admin resolution, member denial, audit persistence and resolved-filter visibility. Continue routine monitoring; this is not production monitoring certification. | Operations owner | Retain the current staging scheduler and monitor cron.job_run_details, pg_net responses and incident receipts. Do not repeat the same acceptance run without a failure signal. |

## What is implemented locally already

The following should be treated as existing code, not re-created:
- Public pages, locale routing, member portal and church admin shell.
- Better Auth integration, role/permission checks, member lifecycle and audit patterns.
- Attendance, visitor follow-up, ministry assignments/activities/reports, events and waitlists.
- Pastoral care, prayer requests, discipleship and service requests with sensitive-scope protections.
- Finance giving, reversal, expenses, period controls and maker-checker-payer separation logic.
- Content/publishing, media storage integration, announcements and email campaign safety.
- Reports, settings, operational health checks and a restricted incident console.
- Database-backed pagination across major admin/member lists and histories.
- Responsive public/admin/member layouts, localized error states and browser-visible request-failure feedback.

These are implementation inventory statements, not blanket release PASS claims.

## One final acceptance run, not dozens of repeated test threads

After R1-R3 are resolved, run a single coordinated staging acceptance using synthetic records and a controlled test inbox. Reuse sessions and fixtures where possible. Verify:

1. Deployment, database connection, storage, migrations/RLS/grants and backup/restore.
2. Sign-in, invitation, password setup, role enforcement and session security.
3. Member lifecycle and visitor-to-member follow-up.
4. Attendance and event registration/waitlist/cancellation.
5. Ministry leader scope and ministry reporting.
6. Pastoral/prayer confidentiality and member self-service.
7. Finance receipt upload/download, expense submit/approve/pay, period close and reconciliation.
8. Publishing, media rights/visibility and public rendering.
9. Email consent, unsubscribe, bounce/complaint suppression, webhook persistence and scheduled report delivery.
10. Mobile usability, bilingual public content, accessibility and operational alerts.

Every journey receives one outcome: **PASS / FAIL / BLOCKED / INCOMPLETE**, with a short evidence link and cleanup confirmation. A failure creates a focused fix; it does not restart every previously passed suite.

## Explicit stop rules

- Stop pagination work. It is not the current blocker.
- Stop repeating the 49-check local quality gate unless code changes justify a fresh run.
- Do not edit historical migration files or ledger checksums. Do not apply migrations until the exact-source or approved-attestation gate passes and the appropriate backup/restore gate is met.
- Do not apply staging DDL without a fresh, complete, data-inclusive staging backup/PITR point and isolated restore validation.
- Do not enable email campaigns or send to congregants while hosted provider configuration and end-to-end consent/delivery checks are incomplete.
- Do not deploy or modify production.
- Preserve all pre-existing changed paths. No reset, checkout, branch switch, cleanup of unknown files, commit or push as part of this register.

## Immediate next move

Resolve the **0048 local migration-history mismatch** through exact source recovery or an explicitly approved, fail-closed catalog attestation. Then verify whether the local migration chain is fully current. In parallel, obtain the external access needed for a current staging commit/schema/backup review. Do not reopen pagination.


## Decision update - migration 0048 (2026-12-29)

The repository owner explicitly approved the 0048 catalog-attestation approach and accepted its documented limitation for manifest SHA-256 `59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad`.

Read-only `pnpm db:migrate:church:status` then passed the 0024 and 0048 attestations and validated the local ledger: **48 applied, 2 pending** (`0049_operational_alert_delivery_claims.sql` and `0050_operational_alert_provider_receipt.sql`). The approval value was supplied to that process only and removed afterward; it was not persisted. No migration was applied, and no staging/production resource, Vercel setting, deployment, commit or push was changed.

**R1 status:** local historical checksum gate is PASS under the explicitly approved attestation. The migration chain is not fully current because 0049 and 0050 remain pending. Migration execution is still gated by the separate backup/restore requirement and separate authorization. Staging readiness and access remain a distinct workstream.


## Staging database and deployment audit update - 2026-12-29

A read-only Supabase/Vercel review supersedes the earlier assumption that staging was wholly unreachable:

- Supabase project `fpct-ararat-city-church-staging` (`hbwisnsgduwnphqrmcjp`) is `ACTIVE_HEALTHY`.
- Supabase migration history records 0047, 0049 and 0050, but not 0048. Staging catalog confirms the 0048 featured-image column/constraint are absent while 0049/0050 schema objects are present. The local ledger has 0049/0050 pending even though their expected schema objects are already present locally. This is migration/schema drift requiring backup-gated reconciliation, not permission to run migrations.
- Latest Vercel preview for the branch points to committed HEAD `102cbcd0541dd640682b3b2f1e91302ad99ba6fe` and is READY. It does not contain the 67 uncommitted local paths. SSO protection is `all_except_custom_domains`; only the default Vercel domain is attached, so application access remains blocked for ordinary staging QA. Eighteen branch-scoped Preview variables are configured; no values were decrypted. Local `.env.staging.local` is absent.
- Full schema inventory flags RLS disabled on `app.web_engagement_events`, `app.automation_runs` and `app.email_campaign_events`. SQL checks found no anon/authenticated schema usage or table grants, but no RLS policies exist. A backend-only policy proposal is documented separately; nothing was changed.
- Supabase project health and schema were checked read-only. Current data-inclusive backup/PITR and isolated restore could not be verified through the connected project tools. R2 remains BLOCKED.

Detailed evidence and proposed RLS SQL: `docs/security/STAGING_DATABASE_AND_RLS_AUDIT_2026-12-29.md`.

## Execution correction - 2026-12-30

- R1 local migration reconciliation is PASS: 50 applied, 0 pending. A full local pre-0049/0050 custom-format backup was created, its restore catalog validated, and the archive restored successfully into an isolated PostgreSQL 18.6 database before applying the two idempotent migrations. The backup and manifest are preserved under ../_fpct-archive/database/local-pre-0049-0050-20261230/.
- R2 remains INCOMPLETE. The staging RLS/webhook SQL was applied on 2026-12-29 after isolated restore of the partial app/public archive; the full Supabase backup and Storage object recovery gate is still outstanding. Do not repeat or broaden the staging DDL.
- R16 staging SMTP operational alert delivery and recurring scheduler are already verified in docs/qa-evidence/P2.4-operational-alert-delivery.md and docs/qa-evidence/P2.4-staging-scheduler.md. This supersedes the earlier statement that no external scheduler or hosted delivery was configured.
- No production changes, production deployment, new Vercel environment variables, commit or push were made during the 2026-12-30 local migration work.

## Additional source and deployment verification - 2026-12-30

- Vercel read-only inspection: latest preview is READY for the current committed branch HEAD 102cbcd; the project has one verified default vercel.app domain and the connected team/account has zero registered custom domains. SSO therefore continues to block ordinary external staging access.
- Source color-token inventory: zero raw six-digit hex color literals or arbitrary hex Tailwind color utilities across TypeScript, TSX and CSS files under src. This supports closing the token-migration portion of R14; it does not claim a new full visual or accessibility sign-off.

## Live staging recovery-gate check - 2026-12-30

Read-only Supabase checks against staging project `hbwisnsgduwnphqrmcjp`:

- Project remains `ACTIVE_HEALTHY` on PostgreSQL 17.12.0.009; no development branches are present.
- Supabase security, performance and health checks completed with no warning-or-higher issues returned by the platform issue checks. This is a platform check result, not a substitute for application-level security acceptance.
- The `storage.buckets` / `storage.objects` inventory currently returns two configured buckets (`fpct-private-documents`, `fpct-public-media`) and zero object metadata rows in both. This lowers the current known Storage recovery scope, but does not prove object-store backup/restore capability or exclude unindexed/orphaned provider objects.
- The connected Supabase tools expose database inspection and migration operations but no backup-download, PITR inventory, or isolated project-restore operation. The local Supabase CLI is not installed on the authorized workstation. No new backup or restore could therefore be obtained or verified in this pass.
- Supabase's current backup documentation confirms that database backups do not include Storage object bytes; those require a separate object export/recovery path. See https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/storage/management/download-objects.

**R2 remains INCOMPLETE.** Do not treat zero current object rows or platform health checks as a completed backup gate. Obtain administrator access to the Dashboard/Management API or an approved CLI environment, inventory the actual backup/PITR recovery points, and perform an isolated database restore. Separately confirm Storage object export/recovery, even if the current metadata inventory remains empty. No staging DDL, project setting, data, deployment, production resource, commit or push was changed by this check.

## Domain route investigation - 2026-12-30

- Rechecked Vercel directly: the FPCT team (`fpct1`, Hobby plan) has zero registered domains; the project has exactly one verified domain, `fpct-ararat-city-church.vercel.app`. The current preview remains READY at committed SHA `102cbcd0541dd640682b3b2f1e91302ad99ba6fe`.
- Public search identifies `https://fpct.or.tz/` as the Free Pentecostal Church of Tanzania's national web domain. Its current indexed landing page says the site is coming soon. This is a potential no-purchase route only if national FPCT leadership authorizes a church subdomain and the domain/DNS administrator agrees to create and delegate it. The project team must not assume ownership or alter national DNS.
- Recommended decision path: ask national FPCT/domain administration whether a subdomain such as `ararat.fpct.or.tz` (name subject to their approval) can be delegated to the Vercel staging project. If not, church leadership must provide an already-owned domain or explicitly approve a new registration and its cost/registrant details. No domain was purchased, attached, or modified.
- Evidence: public FPCT domain search result `https://fpct.or.tz/`; Vercel account/project domain inventory checked read-only on 2026-12-30.

**R3 remains BLOCKED pending domain-owner authorization and DNS control.** The default Vercel URL remains SSO-protected and does not satisfy public invitation/browser acceptance requirements.


## Execution update - 2026-12-30 17:14 EAT

This update is append-only. Earlier register entries remain intact as historical evidence.

- **R8 / CSP implementation sub-gate: PASS (LOCAL + LOCAL PREVIEW SMOKE).** The current branch already contains Next.js 16 proxy nonce propagation, a nonce-based report-only policy limited to Vercel Preview, a narrowly scoped inline-style-attribute exception, and no `unsafe-eval` or inline-script allowance. The root layout is dynamic and preview HTML is `private, no-store`. Existing evidence in `docs/security/SECURITY_HEADERS_CSP_AUDIT.md` records passing CSP/header contracts, TypeScript, targeted ESLint, optimized Next.js build, and six successful local preview-mode route smokes with unique nonces. This does **not** close staging violation review or policy approval: R3 still blocks ordinary staging browser access, and the report-only policy has no reporting collector. Do not enable CSP enforcement or production CSP on this evidence alone.
- **R16 / operational alert delivery: PASS (STAGING).** The five-minute staging scheduler remains active. On 2026-12-30, the live health endpoint returned HTTP 200 with database connected and media storage available; the two historical incidents were resolved. The 13:55 UTC dispatch was the last accepted alert; the 14:00, 14:05 and 14:10 UTC dispatches each returned HTTP 200 with zero emails attempted. The preceding 24-hour history included earlier sends before deduplication was deployed; it must not be described as duplicate-free for the full 24 hours. Monitoring verification is recorded in the conversation evidence; no additional test run is required without a new failure signal.
- **Local branch preservation note:** the checked-out branch remains `staging/task-18-email-campaign-audit` at `102cbcd0541dd640682b3b2f1e91302ad99ba6fe`, with the existing dirty/untracked work preserved. It is two commits behind `origin/staging/task-18-email-campaign-audit`; the two remote commits contain the operational-alert fixes. No pull, merge, rebase, checkout, reset, commit or push was performed because the local worktree has overlapping uncommitted alert-source and test changes.
- **R2 remains BLOCKED:** connected Supabase project tools do not expose a verifiable full data-inclusive backup/PITR inventory, backup download, or isolated project restore. No staging DDL is safe to perform until the administrator supplies a current recovery point and restore evidence, including a separate Storage object recovery check.
- **R3 remains BLOCKED:** no church-authorized custom staging domain/DNS delegation is available. The default Vercel domain remains SSO-protected. Do not disable SSO or modify national FPCT DNS without domain-owner authorization.
- No production access or changes. No staging database/schema/settings/deployment changes in this continuation. No previously passing pagination, quality-gate, CSP, or alert-delivery suites were rerun.

**Next executable gate:** obtain the R2 backup/PITR + isolated-restore evidence and R3 domain-owner decision. Until those external prerequisites arrive, R4-R7, the remaining R8 policy/MFA decisions, and R9-R13/R15 hosted or human acceptance items cannot be truthfully marked PASS. Continue to keep campaigns disabled and use synthetic records/test inboxes only.



## R2 recovery-path investigation - 2026-12-30

- Supabase organization plan is **Free**. Supabase's current platform documentation says automatic daily backups are provided on Pro/Team/Enterprise; Free projects should use a manual CLI/pg_dump export. No daily-backup or PITR recovery point can be assumed for this staging project.
- Staging is PostgreSQL 17.12. Read-only inventory: database size approximately 16 MB; 12 non-system schemas; 91 base tables. Schemas include app (41 tables), auth (27), cron (2), net (2), public (4), realtime (3), storage (10), supabase_migrations (1), and vault (1), plus empty extension/graphql schemas.
- Two Storage buckets exist: private `fpct-private-documents` and public `fpct-public-media`. The database currently reports **zero rows in storage.objects**. This is a metadata inventory only; Supabase explicitly excludes Storage object bytes from database backups, so object listing/export must still be checked independently.
- Three Vault secrets exist. The project root encryption key is stored outside PostgreSQL and is not included in database dumps. Supabase documents the Management API `GET /v1/projects/{ref}/pgsodium` endpoint as the recovery path for the 64-character root key. Preserve this key separately and configure it in the isolated restore; otherwise the three encrypted Vault secrets cannot be decrypted after a manual migration.
- The branch-scoped Vercel Preview `DATABASE_URL` points to the staging session pooler (port 5432) as `fpct_staging_runtime`. This role cannot SELECT from Auth, Storage, Vault, or several protected app tables. It is **not** a full-backup credential.
- The connected Supabase SQL tool runs as `postgres`, which has SELECT on all 91 base tables. A direct `postgres` session-pooler connection using the existing staging database password is therefore the viable logical-dump route. That password is not exposed by the connected tools. Do not reset it merely to make the backup work; a password reset is a staging credential change and requires explicit approval if the existing password cannot be recovered.
- Workstation has PostgreSQL 18.6 `pg_dump`/`pg_restore`. Its local PostgreSQL 18 instance lacks `pg_cron`, `pg_net`, and `supabase_vault`, so it is not a faithful restore target. Docker Desktop is installed, but its Windows service is stopped; the current remote account cannot start the service without elevation. No restore was attempted.
- Required next inputs: the existing staging `postgres` database password, a short-lived Supabase Personal Access Token to export the Vault root key (or a user-exported root-key file), and Docker Desktop running for the isolated Supabase-compatible PostgreSQL restore. Credentials should be entered locally and stored only as Windows DPAPI-protected files; do not paste secrets into chat.
- Official references: https://supabase.com/docs/guides/platform/backups ; https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore ; https://supabase.com/docs/guides/database/vault ; https://supabase.com/docs/reference/api/v1-get-pgsodium-config .
- No staging or production database, schema, data, credentials, settings, or deployments were changed. No backup file has yet been created. R2 remains **BLOCKED pending credentials and a compatible isolated restore runtime**.
