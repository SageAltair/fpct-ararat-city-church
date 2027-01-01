# FPCT Ararat City Church: implementation status

Last source inventory: 2027-01-01
Branch inspected: staging/task-18-email-campaign-audit

## How to read this register

This is a source-code inventory, not a declaration that every workflow is production-ready. **Implemented** means there is a corresponding route/module/UI or database capability in the repository. **Verification outstanding** means the complete user journey has not been re-proven against the current deployed application in this inventory. A feature is not release-ready merely because its files exist or its static tests pass.

## Current repository baseline

- Next.js App Router application with Better Auth and PostgreSQL (`pg`).
- 53 numbered application SQL migration files in `database/migrations/` and four historical staging-only SQL records in `database/staging-migrations/`.
- Server-side Supabase Storage adapter with separate public-media and private-document buckets. The staging bucket integration was previously verified; see `STAGING_RECONCILIATION.md` for the dated evidence and its scope.
- English and Kiswahili support is implemented across public, admin and member-facing areas. Complete route-by-route translation verification must be treated separately from the existence of translation helpers.
- Local and staging configuration files are separate and ignored by Git. Production remains outside this implementation activity.
- Current work branch: `staging/task-18-email-campaign-audit`. The local migration ledger contains 50 recorded rows, but the migration runner is currently BLOCKED at the 0048 historical-checksum/catalog-attestation gate; the missing 0040 source file has been restored from Git history. Local 0051-0053 remain unapplied. Staging migrations 0051, 0052 and 0053 are recorded as applied; 0052 protects the shared auth rate-limit table and 0053 adds DOCX/TXT MIME support to the media buckets. Production remains untouched.

## Evidence added 2027-01-01 - authentication and private document resources

### Authentication findings

- Both staging super-admin accounts exist, are email-verified, are not banned, and have Better Auth password credentials. Their credential records were last updated on 2026-12-18; no password update was recorded during the 2027-01-01 incident. The latest recorded sign-in counter was one request, not a lockout.
- The existing staging super-admin session was created at 14:50 UTC. The staging BETTER_AUTH_SECRET environment variable was updated at 15:46 UTC. That invalidates cookies signed with the prior secret and explains why an existing session could stop working; it does not by itself change the stored password.
- The current Vercel preview environment trusts the generated branch/unique preview origins, but its configured BETTER_AUTH_TRUSTED_ORIGINS, BETTER_AUTH_URL and FPCT_PUBLIC_APP_URL do not include the stable fpct-ararat-city-church-fpct1.vercel.app alias. Better Auth rejects requests from an untrusted Origin before password verification. The old login form displayed many non-401 server errors as “email or password is incorrect”; that misleading mapping has been fixed.
- trusted-origins.ts now includes explicit canonical app URLs from BETTER_AUTH_URL, FPCT_PUBLIC_APP_URL, NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_APP_URL, while retaining Vercel preview-origin handling and keeping preview metadata out of production. The forgot-password form now rejects SSO redirects/non-JSON responses instead of falsely reporting success and distinguishes rate-limit and server failures.
- Local auth API checks: session endpoint HTTP 200; a synthetic invalid sign-in with a valid local Origin returned the expected 401; the same request without an Origin returned 403; a synthetic nonexistent-account reset request returned the Better Auth success-shaped response without sending email. Local SMTP verification passed in the earlier environment check. Staging SMTP delivery and an actual reset-email redemption have not yet been verified.
- Commit e607618 was pushed and its Vercel status check is SUCCESS for the current branch preview at https://fpct-ararat-city-church-git-staging-task-18-email-248cfa-fpct1.vercel.app. The stable staging alias still points to an older deployment. Vercel environment-secret reads, deployment listing and alias assignment return 403; no Vercel CLI is installed on the connected workstation. No stable-alias or environment-variable changes have been made. Use the branch preview as the current test URL; successful sign-in and actual reset-email redemption for the user's account remain unverified.
- Local and staging role assignments are not identical: one account is a member locally but a super-admin in staging; another is a local super-admin. No role was changed.

### Private document library

- Recovered all 10 originals from the preserved archive at _fpct-archive/resources/quarantine-20261224 after the expected external copy was found missing. All 10 match the archive SHA256SUMS.txt. Nine also match commit 0bec73f; Uongozi.txt differs from the Git-derived version, so the archive version was restored and the Git variant retained separately under alternate_git_recovery. The external recovery manifest records the archive source, size and SHA-256 for each original.
- Uploaded 7 PDFs, 2 DOCX files and 1 TXT file to local private storage and staging's private fpct-private-documents bucket. All 10 files were read back from each storage backend and their SHA-256 values matched the recovered originals.
- Created 10 local and 10 staging app.media_assets records with media_type=document and is_public=false. Staging object metadata sizes match all 10 database file_size_bytes values. A query confirmed zero matching objects in the public-media bucket.
- The admin resource cards now open PDF/TXT files in a new browser tab and retain download behavior for DOCX. Upload validation accepts PDF, DOCX and UTF-8 TXT with signature checks. Publication rights remain unverified; these files are private admin previews only and must not be made public without documented rights approval.

### Migration state and verification boundary

- Restored database/migrations/0040_shared_auth_rate_limits.sql from Git history because commit c7f040 had removed a migration source file still referenced by the local ledger. The local migration runner now passes that missing-file check but remains blocked at the 0048 historical-checksum/catalog-attestation gate. No approval flag was forced. Local migrations 0051-0053 remain unapplied.
- Staging migration 0053 (20270101170713) was applied to add DOCX/TXT MIME types to the public/private storage bucket allowlists. Staging migration history records 0051, 0052 and 0053. No production resource was touched. The independent full-project backup/PITR restore remains unverified.
- Verification after the final resource-link change: test:file-signatures PASS; test:auth-security-config PASS; test:public-app-url PASS; test:media-rights-policy PASS; test:public-resource-rights PASS; test:media-storage PASS; TypeScript PASS; lint:source PASS with two pre-existing no-unused-expressions warnings in test-public-dark-theme.mjs and test-public-header-controls.mjs; production build PASS. The build emitted a non-fatal Next.js database-compaction warning. The media-storage negative-path test emitted expected missing-file operational logs, but completed with exit code 0. git diff --check PASS (line-ending notices only). The staging login/reset workflow remains INCOMPLETE until Vercel alias/environment access is repaired and a real password-reset email is received and redeemed.

## Feature inventory

| Area | Repository evidence | Status | Remaining release evidence / work |
|---|---|---|---|
| Public website | Home, about, church-life, announcements, events, ministries, resources, visit and contact routes | Partially implemented | Visit/contact pages and homepage attendance CTA are implemented; verified gathering time/address must be supplied in church settings. Public contact/prayer forms, privacy page and complete visitor follow-up journey remain outstanding. |
| Authentication | Better Auth routes, login, registration, reset-password pages, member claim/password/session APIs | Implemented; staging verification incomplete | Login error handling now distinguishes invalid credentials from origin, rate-limit and server failures. Trusted origins include explicitly configured canonical app URLs. Staging accounts exist and are verified, but the stable staging alias is not in the current trusted-origin configuration; the active session predates the 2027-01-01 Better Auth secret update and is no longer valid. Reset-email delivery and successful staging sign-in still require a deployed fix and live verification. Local migration verification remains blocked at 0048. |
| Admin dashboard | `/admin` and role-aware dashboard client | Implemented | Confirm all role-specific summaries and links against current staging data |
| Member management | Member list/create/detail, profile editing, account invite/link, role manager, repository and validation | Implemented | Complete admin-to-member portal lifecycle and duplicate/data-integrity review |
| Member portal | Dashboard, attendance, discipleship, events, ministries, notifications, prayer, profile and requests | Implemented | End-to-end verification of each action and visibility boundary |
| Attendance | Session creation/detail, check-in, QR, close session, reports, self-check-in APIs | Implemented | Complete event-day workflow, exports and duplicate check-in behavior |
| Visitors | Registration, list/detail, follow-up, consent and conversion APIs/UI | Implemented | Verify full visitor-to-member lifecycle and consent handling |
| Ministries | Ministry list/create/detail, activities, assignments, attendance and reports | Implemented | Verify leader permissions and complete activity/attendance/report workflow |
| Events | Public/admin/member registration, roster, waitlist, confirmation and cron promotion | Implemented | Shared public registration/waitlist abuse controls are implemented locally; verify migration 0042, deployed behavior, hosted delivery/cron and cancellation notifications on staging |
| Pastoral care | Prayer requests, care cases/notes, discipleship paths/enrollments/check-ins | Implemented | Verify sensitive record access with real role sessions and complete pastoral workflows |
| Finance | Giving entry/reversal, expenses, receipt handling, period controls, finance audit; giving verification workflow removed | Implemented | Authenticated staging receipt upload/download and complete expense approval/payment/reconciliation journey. New giving is recorded on entry; legacy verification metadata remains read-only for historical records. |
| Content and publishing | Admin content workspace, event/sermon/media forms, edit/report/visibility controls | Implemented | Re-test publishing lifecycle and public rendering after current code changes |
| Communication | Announcements, ministry targeting, email campaign drafts/sending, preferences and analytics | Implemented | Verify actual delivery, retry, consent, unsubscribe/preference behavior and failure reporting in staging |
| Reports | General/monthly and ministry reporting, recipients and delivery scheduling | Implemented | Verify generated report accuracy and actual scheduled delivery in staging |
| Church settings | Settings page/form and public settings API | Implemented | Verify every editable setting affects public/admin behavior and both locales |
| Audit | Admin audit view and module audit events | Implemented | Confirm coverage and privacy-safe metadata for all sensitive operations |
| Infrastructure and release | Migration runner, staging configuration, storage adapter, backup/reconciliation documentation and release QA script | Partially verified | Local Phase 03 integrity suite passes against an isolated PostgreSQL test database. Staging migration parity, public invitation domain, hosted deployment configuration, backup/restore drill and operational monitoring remain outstanding. |

## Known repository/documentation issues found in this inventory

1. `README.md` described PostgreSQL, authentication and testing as planned. That is obsolete and has been corrected to reflect the current implementation.
2. `docs/architecture/ARCHITECTURE.md` described local filesystem media and Cloudflare R2 as the current/intended storage path. The application now uses Supabase Storage; the architecture document has been corrected.
3. `src/modules/contact/` and `src/modules/website/` are empty directories, not implemented modules. They must not be counted as delivered functionality.
4. Several admin route files are intentionally thin route wrappers. Their real implementation lives in imported presentation workspaces and repositories; file length alone is not a measure of completion.
5. Some historical sections in `docs/operations/STAGING_RECONCILIATION.md` describe earlier states. Read the dated superseding sections in sequence; do not treat the first section as current.

## Release blockers / evidence still required

- Staging deployment/authentication is not yet closed: the latest branch preview and the stable `fpct-ararat-city-church-fpct1.vercel.app` alias point to different deployments. The stable alias is absent from the current `BETTER_AUTH_TRUSTED_ORIGINS` value, so sign-in POSTs from that origin can be rejected before password verification. The login page previously mislabeled those server errors as bad credentials; this is now corrected in source. Vercel environment-secret reads return 403 and no Vercel CLI is installed on the connected workstation, so alias/environment updates and reset-email delivery remain BLOCKED pending authorized Vercel access.
- Migration parity is still incomplete. The local app.schema_migrations ledger contains 50 rows, but the runner stops at the 0048 historical-checksum/catalog-attestation gate; local 0051-0053 are pending. Staging supabase_migrations.schema_migrations records 0048 and 0051-0053, including the new 0053 media MIME allowlist update. The 0053 change only adds DOCX/TXT MIME types to the existing public/private bucket allowlists; it did not alter existing objects or application data. The previously documented 0052 rate-limit protection remains applied. No independent full-project backup/PITR restore has been verified; avoid further staging DDL until that prerequisite is satisfied.
- Complete authenticated browser workflows must be verified against that current staging build, rather than inferred from old route smoke tests or source assertions.
- Actual email delivery, cron execution, finance receipt upload/download, event waitlist notifications and report delivery need current staging evidence.
- Database backup and restore need a recent, documented restore drill. The connected Supabase tools cannot list/download backups; inspect the staging project at Dashboard -> Database -> Backups. A schema-only snapshot is not a data backup, and a backup file existing is not equivalent to a successful restore.
- Public website needs a final visual/responsive/accessibility/SEO pass.
- Production environment configuration, domain, deployment permissions, production database and storage readiness must be reviewed only after staging is approved. No production changes are authorized by this register.

## Execution order

1. Obtain authorized Vercel project access; align the stable staging alias, Better Auth base URL, trusted origins and password-reset bypass URL. Keep production untouched.
2. Deploy the current branch and verify the exact deployed commit, login, password-reset email delivery and reset completion for the existing super-admin accounts.
3. Reconcile the local 0048 historical-checksum attestation and apply pending local migrations only after the source/schema evidence is accepted. Keep staging migration parity separately documented.
4. Verify the private document library in the authenticated local and staging admin UI; retain private visibility until rights evidence is approved.
5. Run one coordinated authenticated staging workflow covering member lifecycle, visitor conversion, attendance, ministries, events/waitlist, care, finance, content, communication and reports. Reuse one session and synthetic fixtures; clean them up.
6. Complete infrastructure restore/delivery checks and public website review, then produce a final release decision with explicit PASS / FAIL / BLOCKED / INCOMPLETE evidence.

## Verification boundary

This register was created from repository routes, module directories, migration filenames, package scripts and existing dated operational notes. It does not claim that all features were freshly tested, that the current code is deployed to staging, or that production is ready.

- A staging-only reconciliation candidate is prepared in database/staging-migrations/20261221_fpct_staging_schema_reconciliation.sql. It skips local-only migration 0021, repairs two stale constraints, and creates RLS policies/grants for fpct_staging_runtime on new tables. It passed two atomic executions against an isolated local PostgreSQL clone reconstructed from the staging schema-only snapshot, including idempotency and finance-trigger behavior checks. It has not been applied to staging. A complete recoverable backup/PITR point and deployed-commit verification remain hard prerequisites.

## Evidence added 2026-12-23

- Isolated local PostgreSQL test database `fpct_phase03_test` was created on loopback port 55432; all 39 repository migrations applied there. No staging or production database was changed.
- `pnpm run test:phase03`: PASS, 27 integrity checks. This covered cron authentication, church settings, member lifecycle/audit rollback, media deletion and restoration, brand-media reference protection, email campaign retry/concurrency and runtime grants. Email delivery used a fake provider.
- `pnpm run test:authorization`: PASS, 249 assertions across eight roles, including removal of giving verification permission and endpoint/UI references.
- TypeScript, targeted ESLint, next build and git diff --check: PASS.
- Giving verification API and UI actions were removed. New giving records and imports are stored as recorded. Existing verified, rejected and pending-verification records and their audit/export metadata were preserved; no financial records were rewritten.
- Media used as the church logo/favicon is protected from deletion or privatization. Church settings reject missing, private or unsupported brand media.
- Visitor contact consent now records timestamp and capturing user. Member date-only normalization was corrected for node-postgres local-date parsing.
- Outbound password setup, password reset, email verification and waitlist links now require a public HTTPS custom domain. The member invitation API checks this before creating or linking a portal account. The existing Vercel preview aliases are SSO-protected, so the staging invitation workflow intentionally refuses to send links until a public custom domain is configured and verified.
- Authenticated local finance CSV import E2E: PASS. A temporary Better Auth super-admin exercised both giving and expense import pages, templates and API preview/commit routes. Database reads confirmed giving status `recorded` (TZS 125.50), expense status `submitted` (TZS 75.25) with no approver or payer, per-record audit entries, duplicate-reference rejection, preview without writes and complete fixture/account cleanup. Available as `pnpm run test:finance:imports:e2e`; this does not establish staging behavior or browser file-picker automation.
- Finance import documentation now matches the removed giving-verification workflow: new giving is recorded immediately; expense maker-checker approval/payment remains separate.

- Authenticated local directory CSV import E2E: PASS. One temporary Better Auth super-admin session exercised member, ministry, ministry-assignment and visitor import pages/templates/APIs. Two rows per domain were previewed without writes, committed, queried directly from PostgreSQL and then fully cleaned up. Member records received generated ACC numbers and individual plus batch audit events; ministry types/status, assignment leader/member roles, visitor locale/first-visit/contact-consent values persisted correctly; duplicates were rejected and the one-active-leader rule was verified. All four import pages returned HTTP 200. The member import page was moved to the shared CSV component after its dedicated page returned HTTP 500; the member CSV template was aligned to supported fields by removing the unsupported country column. Available as `pnpm run test:directory:imports:e2e`; local only.
- Authenticated local event-registration and visitor-care E2E: PASS. A temporary super-admin created a draft event through the API, it was published only in the local QA database to avoid member notifications, and two public attendee registrations were created. Duplicate registration was rejected; the authenticated roster was protected; staff status changes to attended/cancelled worked and an invalid transition was rejected. Visitor creation, denied phone contact without consent, permitted in-person follow-up, explicit consent capture, permitted phone follow-up, history, due-follow-up queue and audit trail were verified. All test users, events, registrations, visitors, follow-ups and audit rows were removed. Available as `pnpm run test:event-visitor:workflows:e2e`; local only.
- Local automation schedule verification: PASS. All four named Vercel Schedules entries parse and match their intended routes, five-field expressions and GET method. UTC expressions map to the admin page's Tanzania times (UTC+3). Visitor-follow-up and event-waitlist endpoints returned 401 for both missing and incorrect bearer tokens. The event waitlist service test passed FIFO promotion and 24-hour offer expiry. No valid-token cron job was invoked, no notification/email side effects were triggered, and no remote Vercel schedule registration or deployment was changed or claimed.
- Finance period controls: PASS, 7 targeted tests. Initial opening cash balance is captured during first-period reconciliation; subsequent periods carry forward the previous closed count. Closed-period snapshots remain immutable, new giving/cash payments are blocked for closed periods, and a current-period compensating reversal is permitted. No opening-balance CSV import is required.
- Public account-link URL policy: PASS. `pnpm run test:public-app-url` confirms only a public HTTPS origin is accepted; localhost, private IPs and Vercel preview aliases are rejected, and password-reset/email-verification paths preserve their tokens when canonicalized. TypeScript, targeted ESLint, package JSON parse and `git diff --check` passed after adding this regression test.
- Staging invitation/password-setup E2E: BLOCKED before any staging mutation or email send. `.env.staging.local` has no `FPCT_PUBLIC_APP_URL`; its `NEXT_PUBLIC_APP_URL` is a protected `*.vercel.app` preview alias, and `BETTER_AUTH_URL` is localhost. The safe URL resolver correctly rejects all three as an email destination. The staging invitation script also requires `FPCT_STAGING_ADMIN_PASSWORD`, which is absent. Vercel project-domain API access returned 403 and no Vercel CLI is installed on the connected machine, so no custom domain could be verified or configured. Staging and production were not changed. Once a publicly reachable HTTPS custom domain is assigned to the staging app and `FPCT_PUBLIC_APP_URL` plus the authorized staging admin password are configured, rerun the invitation flow and redeem the link end-to-end.
- Public registration fail-closed E2E: PASS, local only. With local SMTP configured but no safe public origin, the registration eligibility endpoint returned 503; a direct POST to Better Auth's sign-up endpoint (bypassing the UI preflight) was also blocked by the server-side create hook. PostgreSQL confirmed no portal user was created and the member remained unlinked. Temporary admin/member fixtures were removed and cleanup counts were zero. Available as `pnpm run test:registration:guard` (requires local app on port 3000 and a local DB with no public origin).


## Updated Release 1.0 task plan (2026-12-24)

The 2026-12-24 *FPCT Ararat City Church platform audit* has been incorporated into the sequenced implementation register at [docs/operations/RELEASE_1_TASK_PLAN.md](operations/RELEASE_1_TASK_PLAN.md). This plan preserves the single-church modular monolith, requires staging-only verification, and keeps production explicitly out of scope.

The plan now tracks:
- P0 legal/publication rights, server deployment path, patched Next.js version, migration parity, and verified backup/restore.
- P1 locale persistence, encoding, tablet/mobile/accessibility, homepage visitor journey, privacy/consent, rate limiting, staff MFA, least-privilege role scope, invitations, event abuse controls, finance, communications and cron.
- P2 role-specific task-first dashboard, simplified navigation, consistent design system, pagination, error states, CI/browser tests and monitoring.
- P3 gradual architecture cleanup and owner-dependent deferred modules.

**Execution guardrails:** revalidate audit findings against the current branch before editing; preserve unrelated uncommitted work; do not apply staging DDL before a fresh complete backup and verified isolated restore; do not remove the Pages workflow until the server deployment path is proven; do not enable deferred modules without an owner. Release 1.0 remains unapproved until all P0/P1 acceptance criteria and the coordinated staging workflow are PASS.


## Evidence added 2026-12-24

- Task 03 media deletion and member audit: pnpm test:media-delete PASS; pnpm test:member-audit-policy PASS. The local deletion test confirmed the media database record and storage object were removed and one audit event was written. The policy test confirmed canonical member audit coverage, media audit resource, commit-safe deletion, transaction-scoped locking and audit-history visibility.
- Task 03 staging integration test: BLOCKED before any staging mutation because .env.staging.local is absent on the connected workstation. The test guard refused to proceed because the expected staging project URL and staging database/storage credentials were not loaded. No bypass was attempted.
- Task 03 Vercel preview deployment dpl_815mfEUe2dbxJnfBXVSfvS9G69uz for commit 140b083: READY. Initial GET requests returned HTTP 200, but response inspection showed Vercel SSO Login HTML (title Login - Vercel), not the FPCT application. Therefore no application page, API health, database connectivity or resource 404 was actually verified. Preview access is BLOCKED by SSO until an approved access path is available.
- Email/cron/webhook hardening is isolated in commit 85eb8af on staging/email-cron-hardening. Local pnpm typecheck, pnpm lint:source, pnpm build, pnpm test:email-provider, pnpm test:resend-webhook, pnpm test:cron-auth, pnpm test:campaign-delivery-policy and pnpm test:event-waitlist all PASS.
- The email/cron Vercel preview build dpl_8H2NqU7GQoWcvmof6fEUbaJGnR7c FAILED during Next.js page-data collection because branch-scoped DATABASE_URL and BETTER_AUTH_SECRET are absent on staging/email-cron-hardening. The 18 staging variables currently belong to staging/task-03-media-audit; they were not copied. Resend-specific RESEND_API_KEY and RESEND_WEBHOOK_SECRET are also not configured. No production variables or deployment were changed.
- Public resource rights: the audit-identified all-rights-reserved John MacArthur PDF was removed from the current public tree and catalogue on staging/task-03-media-audit. docs/content/RESOURCE_RIGHTS_REGISTER.md inventories the 10 remaining public files as PENDING until authorship, public-domain status or written online-distribution permission is recorded. P0.1 remains IN PROGRESS. Older Git history was not rewritten.
- The audit task plan now records these verified states and preserves the rule that the GitHub Pages workflow must not be removed until the Vercel server path, including database connectivity, is proven.
- Production remains untouched.


- Framework security patch: official Next.js December 2026 security release (15 Dec 2026) specifies Next.js 16.5.2 as the patched Active LTS release for 16.5. The application now pins next and eslint-config-next to 16.5.2 and updates pnpm-lock.yaml. Local typecheck, source lint, media-deletion test, member-audit policy test and production build PASS. Vercel preview deployment dpl_4svKzLVmaFTBfZ1Qqa8SDt3NVh4u is READY; build log confirms Next.js 16.5.2. SSO still prevents real application route/API smoke tests.
- Official reference: https://nextjs.org/blog/december-2026-security-release

## Evidence added 2026-12-24 - Task 04 locale routing

- Added stable locale-prefixed routes for the public homepage, about, ministries, church-life and resources pages: `/sw/...` and `/en/...`. Existing unprefixed public URLs remain available for backwards compatibility.
- Public navigation, homepage pathways, footer home/sign-in links and the public language switch retain the active locale. The language switch stores the preference in a one-year first-party cookie and localStorage, and moves to the equivalent locale-prefixed page. Legacy unprefixed public pages restore the saved preference after church settings load.
- Added locale-prefixed login, registration and password-setup routes. Auth-screen language switches upgrade legacy URLs to `/sw/...` or `/en/...`; login/register cross-links retain the locale.
- Added `pnpm run test:public-locale` as a focused routing contract regression check. Existing public encoding scan remains in place.
- Verification: locale contract test PASS; public encoding scan PASS; targeted ESLint for all changed TS/TSX files PASS; TypeScript PASS; Next.js 16.5.2 production build PASS; `git diff --check` PASS. A local production server on port 3102 returned HTTP 200 for 16 `/sw` and `/en` public/auth routes. Rendered-content checks confirmed distinct Swahili and English homepage/about copy and locale-prefixed navigation/auth links.
- No staging credentials or remote services were used. No database, storage, Vercel, deployment, or production resources were changed.
- P1.1 remains IN PROGRESS: full language-copy alignment, route-by-route human Swahili review and authenticated staging verification remain outstanding.


## Evidence added 2026-12-24 - Task 05 responsive/accessibility baseline

- Public navigation now collapses at and below 1100 CSS pixels. The menu button exposes `aria-controls`, `aria-expanded` and a localized accessible name; Escape closes the menu and returns focus to the toggle. Navigation links close the menu on activation.
- Added a bilingual skip link to the main content landmark and a focusable `#main-content` target. Language selection is exposed as an accessible group. Public interactive controls have minimum 44px targets; mobile menu links are 48px high. Focus indicators are visible and use stronger contrast. Reduced-motion preferences are respected.
- Public body copy and secondary content typography were raised to a readable minimum of 15px where practical. Selected light/dark text and focus color pairs are checked against WCAG AA 4.5:1 contrast in the responsive contract test.
- Added `pnpm run test:public-responsive` for source-level responsive/accessibility and contrast contracts, and `pnpm run test:public-responsive:browser` for real-browser viewport, theme and keyboard checks through Chrome DevTools Protocol.
- Local verification so far: changed-file ESLint PASS; TypeScript PASS; Next.js 16.5.2 production build PASS; responsive, locale and encoding contract tests PASS. Real-browser acceptance PASS: 70/70 viewport checks across all five public routes, in light and dark themes, at 320, 375, 430, 640 (200%-zoom-equivalent CSS viewport), 768, 1024, 1100, 1101 and 1280 CSS-pixel widths. No horizontal overflow. Keyboard menu open/Escape close/focus restore PASS; 48px menu target and links, 44px language controls PASS; skip-link visibility PASS; desktop/mobile navigation breakpoint PASS.
- Repo-wide `pnpm run lint:source` remains FAIL due six existing `@next/next/no-html-link-for-pages` errors in unrelated admin content/reports pages. No unrelated admin files were modified.
- P1.2 remains IN PROGRESS pending full color/contrast audit and assistive-technology review; native 200% browser zoom now PASSes on all 10 public routes. No staging, database, storage, Vercel or production resources were changed.


## Evidence added 2026-12-24 - Task 06 visitor journey (local only)

- Created isolated branch `staging/task-06-visitor-journey` from Task 05.
- Homepage primary action now directs visitors to `/visit`; the secondary action opens `/contact`. Both links preserve `/sw` and `/en`.
- Added `/visit` and `/contact` pages, including locale-prefixed routes. Visit displays the configured gathering schedule and address only when present; if schedule/address is missing it explicitly tells visitors to contact the church rather than inventing a time or location. Directions are generated only from a configured street address.
- Contact page uses the configured church contact names, telephone, WhatsApp and email. Footer now links to Visit and Contact on all public pages.
- Deliberately did not add an unauthenticated visitor/prayer submission endpoint. Existing visitor and prayer APIs require authenticated, permission-checked sessions; there is no verified shared public rate-limit/bot-protection and consent/retention workflow for anonymous submissions yet. A public form without those controls would expose pastoral/visitor data to abuse.
- Privacy page is deferred until P1.4 policy owners approve purpose, access, retention, rights and contact wording. No legal policy or retention promise was invented.
- `pnpm run test:public-visitor`: PASS; locale, encoding and responsive contract tests PASS; TypeScript PASS; targeted ESLint PASS; Next.js 16.5.2 production build PASS; `git diff --check` PASS. Built production server smoke: HTTP 200 for `/visit`, `/contact`, `/sw/visit`, `/en/visit`, `/sw/contact`, `/en/contact`; rendered-language/content markers found.
- No database, staging, storage, Vercel or production resources were used or changed. P1.3 remains IN PROGRESS pending approved Sunday schedule/address, anonymous form controls and responder/follow-up workflow, privacy notice, approved photography and end-to-end follow-up verification.


## Evidence added 2026-12-24 - Task 07 shared authentication rate limits (local only)

- Created isolated branch `staging/task-07-shared-rate-limiting` from Task 06. Better Auth 1.7.30 now selects database-backed rate-limit storage in production (local development remains memory-backed unless explicitly enabled), retaining the existing 10 requests per 60 seconds global rule. The new migration `0040_shared_auth_rate_limits.sql` defines the exact Better Auth `rateLimit` table and last-request index. The church migration runner and runtime grant script include DML grants for the application role.
- Added an integration test that creates a temporary local PostgreSQL schema, applies the migration there, grants the runtime role, and runs the actual project Better Auth instance alongside a second independent instance. Both instances observe the same blocked client IP; a second IP receives an independent counter. Test cleanup drops the temporary schema. `pnpm run test:auth-rate-limit`: PASS.
- Fixed migration checksum instability across Windows CRLF and LF checkouts by canonicalizing line endings before hashing. `pnpm run test:migration-checksum`: PASS. Restored the final-newline-only change in migration 0039 to the exact already-applied version.
- **Local migration status remains BLOCKED:** the read-only migration ledger contains 39 applied rows. After line-ending normalization, two genuine checksum mismatches remain: `0024_financial_period_controls.sql` and `0037_engagement_analytics.sql`. Their related tables/functions are present, but their original applied SQL has not been recovered or reconciled. Do not edit their ledger checksums, baseline, or run migrations until their historical SQL is reconciled.
- The new migration 0040 has NOT been applied to the normal local database. The integration test used and removed an isolated schema. No staging, storage, Vercel or production resources were changed.
- TypeScript and changed-file ESLint PASS. Public API/contact/event/waitlist rate limiting, bot protection, staff MFA, security headers, privacy policy and staging abuse verification remain outstanding; P1.4 is still IN PROGRESS.


## Evidence added 2026-12-24 - Task 08 baseline security headers (local only)

- Added global response headers for `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive camera/microphone/geolocation Permissions-Policy, and `X-Permitted-Cross-Domain-Policies: none`.
- HSTS is emitted only when `VERCEL_ENV=production`, with `max-age=31536000`; it is intentionally absent in local and preview environments. No `includeSubDomains` or preload directive was added.
- CSP is deliberately deferred until inline scripts, external media/font origins, auth redirects, storage and integrations are fully inventoried. Shipping a speculative policy risks breaking sign-in, media delivery or public content.
- `pnpm run test:security-headers`: PASS for local/preview/production policy branches. Local dev HTTP smoke: PASS on `/`, `/visit`, `/contact`, `/admin` (expected login redirect), `/api/health` and `/api/auth/get-session`; every response carried all baseline headers and local HTTP carried no HSTS. TypeScript, targeted ESLint and Next.js 16.5.2 production build PASS.
- No staging, Vercel or production resources changed. Actual Vercel production HSTS response, CSP, browser compatibility, and complete security-header review remain pending. P1.4 remains IN PROGRESS.


## Evidence added 2026-12-24 - Task 09 append-only runtime grants and migration drift

- Read-only inspection confirmed the local migration ledger has 39 applied rows. Line-ending canonicalization resolves the 36 CRLF/LF-only false mismatches; migration 0039 was restored to its exact applied, no-final-newline version. Two genuine historical checksum mismatches remain: 0024 and 0037. Their expected tables, functions, triggers, indexes and policy objects are present in the local schema, but the original applied SQL was not recovered and exact historical equivalence is not yet proven. The migration runner correctly refuses to proceed.
- Runtime privilege inspection found the application role had UPDATE on three tables explicitly described/used as append-only histories: `visitor_follow_ups`, `pastoral_case_notes` and `web_engagement_events`. The update access came from broad default privileges, not from the intended write workflows. Added migration 0041 to revoke UPDATE, and updated runtime-grant synchronization and the manual grant script so the revoke survives later grant synchronization. SELECT/INSERT remain available; analytics DELETE remains available for retention.
- `pnpm run test:append-only-grants`: PASS. It creates an isolated local schema, applies migration 0041 there, connects using the actual runtime role, verifies SELECT/INSERT remain permitted, and proves UPDATE attempts fail with insufficient privilege. Temporary schema is dropped. TypeScript and targeted ESLint PASS.
- Neither migration 0040 nor 0041 has been applied to the normal local database. Local migration status remains BLOCKED by 0024/0037 checksum drift. No data, local production-like tables, staging, storage, Vercel or production resources were changed.
- Next safe step is to recover/compare the original 0024 and 0037 SQL from a verified local backup or repository history, reconcile their exact schema effects, then re-run read-only status before applying pending migrations. Do not edit ledger checksums or force a baseline.


## Evidence added 2026-12-24 - Task 15 public registration abuse audit

- Added `docs/security/PUBLIC_REGISTRATION_ABUSE_AUDIT.md` from direct source inspection of the public member-registration eligibility route, Better Auth sign-up guard/rate-limit configuration, anonymous event registration and waitlist routes, waitlist confirmation flow, and authenticated staff roster API.
- Confirmed the public member sign-up path has a server-side active-member eligibility guard and Better Auth's 10 requests / 60 seconds limiter. Its production database storage still depends on migration 0040; local migration execution remains blocked by unresolved historical checksum mismatches 0024 and 0037.
- Confirmed event registration and waitlist joins already use event-row locking, duplicate/capacity checks and audit writes. However, the anonymous registration, waitlist join, and waitlist confirmation paths have no application-level shared abuse limiter. Eligibility preflight is also unthrottled. Explicit request-body size limits were not found in these handlers.
- Identified inline waitlist email delivery as an abuse-sensitive side effect that must occur only after rate-limit acceptance.
- Recommended local-first sequence: limiter contract/unit tests; isolated PostgreSQL atomic implementation; per-source/per-event/confirmation buckets; bounded request bodies; abuse/concurrency tests; then staging-only verification after migration and backup prerequisites.
- This task is an audit, not an implementation or runtime certification. No app behavior, database, migration, staging, Vercel, storage or production resources were changed. Task 15 findings: **PASS (source audit complete)**; abuse-control implementation: **NOT STARTED**.


## Evidence added 2026-12-24 - Task 15 public registration abuse controls

- Task 15 source audit identified missing shared throttles and body ceilings on eligibility, event registration, waitlist join and waitlist offer confirmation. The audit report is `docs/security/PUBLIC_REGISTRATION_ABUSE_AUDIT.md`.
- Local implementation now includes migration 0042, HMAC-only PostgreSQL counters, Vercel edge-IP-only source identification, per-event/per-contact/per-token fixed-window limits, fail-closed 429/503 responses, and bounded JSON readers on the three anonymous request routes.
- `pnpm run test:public-api-rate-limit`: PASS on an isolated local PostgreSQL schema, including 20 concurrent requests, shared counter behavior, cross-IP contact limit, window reset, no-IP/database failure handling and HMAC-only persistence. The isolated schema was dropped.
- `pnpm run test:public-api-abuse-policy`: PASS. `pnpm run test:public-api-body-limit`, `test:public-api-abuse-policy`, `test:auth-rate-limit`, `test:event-waitlist`, TypeScript, changed-file ESLint, Next.js production build and `git diff --check`: PASS. Daily analytics-retention cron also removes expired limiter rows.
- Migration 0042 has not been applied to the normal local database. Local migration history remains blocked by checksum mismatches 0024 and 0037. Staging and production remain untouched.


## Task 15 follow-up verification - 2026-12-24

- Hardened migration 0042 with row-level security enabled and explicit, idempotently-created policies for each existing runtime role (fpct_local_app and fpct_staging_runtime). The isolated integration test reapplies the migration and verifies RLS/policies before exercising the runtime role.
- The daily analytics-retention cleanup now explicitly targets public.public_api_rate_limits; expiry remains 48 hours and cleanup runs through the existing authenticated retention cron.
- Eligibility email throttling is cross-IP, matching the contact-level protection intent. Event registration, waitlist join and waitlist confirmation retain their per-source plus cross-source contact/token limits.
- PASS: isolated PostgreSQL limiter concurrency/idempotency/RLS checks; bounded-body tests; abuse-policy assertions; TypeScript; changed-file ESLint; production build (102 routes); and git diff --check. The temporary integration schema was dropped.
- Migration status was rechecked read-only and still stops at checksum mismatch 0024_financial_period_controls.sql; 0037_engagement_analytics.sql is also mismatched. Searches of local backup folders, tracked Git history and 44 unreachable Git blobs found no SQL copy matching either recorded checksum. No ledger edits or migration application were attempted.
- Route-level HTTP/E2E abuse verification remains pending until migration reconciliation is complete. Staging remains blocked by migration/backup prerequisites. No staging or production changes were made.

- Final Task 15 regression additions: route-order assertions prove IP/contact/token checks execute before request parsing or registration/waitlist/confirmation side effects; retention-helper unit test verifies only expired public counters are deleted and affected-row counts are reported. Both tests PASS.


## Read-only migration reconciliation - 2026-12-24

- Added `docs/security/MIGRATION_RECONCILIATION_0024_0037.md` after direct read-only inspection of the local PostgreSQL catalog.
- Both migration ledger checksums were retrieved directly. Current SQL checksums are `d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46` for 0024 and `6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7` for 0037; the ledger values differ. The current files match the only tracked Git commit versions found for their paths, so tracked history does not recover the applied SQL.
- Catalog inspection confirms the main 0024 financial-period table, constraints, foreign keys, functions, triggers, index, RLS and runtime policy are present. The main 0037 engagement table, constraints, four indexes, comment and sequence grant are present. This is evidence of schema presence, not proof of exact historical SQL equivalence.
- Found a separate privilege discrepancy: `fpct_local_app` still has UPDATE on `app.web_engagement_events`, although intended append-only grant synchronization revokes it. Migration 0041 remains unapplied behind the checksum guard.
- PASS: read-only database catalog and ledger inspection; source/Git checksum comparison. FAIL: migration status gate. INCOMPLETE: original SQL recovery and full historical equivalence. BLOCKED: normal local pending migrations and staging verification.
- No schema, grant, ledger, data, staging, Vercel, storage or production resource was changed. Do not rewrite historical checksums or bypass the migrator. See the reconciliation report for the safe forward-only recovery sequence.


## Evidence added 2026-12-24 - Task 16 role scope and separation

- Ministry leaders no longer have church-wide event write/registration/export or generic attendance permissions. Their activity attendance routes enforce active leader/assistant assignment to the ministry and deny access to unrelated or church-wide attendance sessions.
- Church administrators no longer have confidential pastoral-case permissions or appear in pastoral case staff assignments. Pastors and super-admins retain access. Prayer requests remain a separate policy question.
- Migration 0043 adds database-level payer/submitter/approver separation with a preflight guard. It is pending and has not been applied to the normal local database.
- `pnpm run test:authorization` and `pnpm run test:expense-separation` PASS. Task 16 TypeScript, changed-file ESLint, Next.js production build and diff checks PASS. No staging or production resources were touched.


- Further backup recovery found eight independent local PostgreSQL dumps containing the exact 0024 ledger entry: checksum `b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd`, applied 2026-12-18 21:29:33 +03, execution 207 ms. The earliest 18 Dec finance-controls dump predates 0024; the subsequent 18/19 Dec dumps contain the row. This confirms the original applied checksum and timing, but not the SQL text.
- The 24 Dec giving-normalization dump passes TOC and schema-only extraction and includes 0037's analytics objects. Its schema_migrations data entry fails extraction with an archive EOF error, so it cannot independently confirm the 0037 checksum. The live ledger remains the evidence for that checksum.
- VS Code local history and local Claude project files were searched for the original SQL identifiers; no copy was found. Google Drive My Drive search found no additional FPCT database artifacts. No backup was restored or modified.
- Recovery result: 0024 checksum/timestamp **RECOVERED**; 0024 original SQL **NOT RECOVERED**; 0037 original SQL **NOT RECOVERED**. Migration gate remains blocked; do not rewrite historical files or ledger rows.


## Evidence added 2026-12-24 - Task 17 cron and scheduled-job safety

- All four Vercel Schedules map to authenticated GET routes and independent PostgreSQL advisory locks. Overlapping same-job invocations are rejected; job start/completion logging is mandatory and fails closed.
- Migration 0044 and the staging grant script cover runtime access to `app.automation_runs`; neither has been applied.
- Cron auth, config, lock contention/release, observability and idempotency tests PASS. No cron endpoint was invoked, no notification/email was sent, and no Vercel secret or deployment was changed.
- Hosted `CRON_SECRET`, staging grants, Preview/Production schedule target and actual run history remain BLOCKED. Vercel documentation warns first deployment may use Production even from a non-production branch; deployment is withheld until project state is confirmed.


## Task 17 additional verification - 2026-12-24

- Expanded `test:cron-lock` to exercise the full `withCronLock` wrapper: same-job overlap returns 409/Retry-After, different jobs remain independent, runtime/migration roles share locks, successful and failed work both release locks, a lost database session releases its transaction lock, pool connection failure returns 503, and uncertain transaction cleanup destroys rather than reuses the connection.
- Expanded `test:cron-observability` with a real local runtime-role transaction: insert an automation run, mark it succeeded, verify the result, roll back, and confirm no test row persists. PASS.
- Lock implementation uses **transaction-scoped** advisory locks acquired with `pg_try_advisory_xact_lock` inside an explicit transaction. This remains pinned to one backend under transaction pooling; the transaction is held open for the bounded job duration and consumes one pool connection.
- PASS: cron auth, schedule mapping, advisory-lock integration, observability, idempotency, TypeScript, targeted ESLint and Next.js production build (102 routes). No cron endpoint was invoked; no email, reminder or waitlist offer was sent.
- Migration 0044 and the staging runtime grant script remain unapplied. The normal local migration runner remains blocked by 0024/0037 checksum drift. Staging and production were not accessed or changed.


## Task 18 - Email campaign delivery and tracking audit - 2026-12-24

- Completed a local source/migration audit. Current campaign controls include active-member and linked verified-account eligibility, explicit consent, a 100-recipient batch cap, per-recipient outcomes, provider message IDs, escaped message HTML and conservative ambiguous-SMTP retry handling.
- Current Task 18 branch does not contain a Resend webhook, provider-event ledger, event signature/replay verification, one-click unsubscribe, provider bounce/complaint suppression or delivery/open/click metrics. The campaign workspace currently reports provider send outcomes, not mailbox delivery outcomes.
- Found an earlier Resend webhook prototype on the separate `staging/email-cron-hardening` branch. Its migration number 0040 conflicts with this branch's `0040_shared_auth_rate_limits.sql`; do not cherry-pick wholesale or reuse the migration number. Port only after review and renumber forward.
- PASS: `pnpm test:campaign-delivery-policy` (7 assertions), `pnpm typecheck`, targeted ESLint and `pnpm test:cron-lock`. No email was sent, no webhook was invoked, no migration was applied, and staging/production were untouched.
- Source audit COMPLETE. Event tracking, unsubscribe/suppression and staging delivery verification remain NOT IMPLEMENTED/BLOCKED. Detailed findings and sequence: `docs/security/EMAIL_CAMPAIGN_DELIVERY_AUDIT.md`.


## Evidence added 2026-12-24 - Task 18 email campaign safety

- Campaign sending now defaults off and requires both `EMAIL_CAMPAIGNS_ENABLED=true` and a configured provider. Drafts remain available; the API and UI both enforce the gate.
- Campaign execution uses transaction-scoped PostgreSQL advisory locks. Uncertain-delivery retry is super-admin-only and API-enforced. Recipients are rechecked for current consent, active membership, verified account and unchanged email immediately before sending. Skips are tracked separately from failures and provider attempts.
- SMTP 4xx/5xx responses are classified as explicit rejection; 2xx/3xx or malformed response codes remain ambiguous for non-idempotent providers.
- Authorization, campaign-policy, shared cron-lock and rollback-only local email integration tests PASS. TypeScript, targeted ESLint and Next.js build PASS. No live email was sent.
- Resend webhook signature/event tracking and one-click unsubscribe/List-Unsubscribe are still BLOCKED. Do not enable campaigns until those flows are implemented and verified in staging. No migration, staging or production changes.


- Task 18 implementation update: added the local Resend webhook verification/ingestion route, recipient event timestamps, deduplicated event-ledger migration 0045, setup instructions and campaign outcome counters. `pnpm test:resend-webhook` passes. Migration 0045 is pending and must not be applied until checksum reconciliation is resolved. The webhook has not been database-integration-tested or connected to a live Resend endpoint. One-click unsubscribe and hard-bounce suppression remain incomplete; `EMAIL_CAMPAIGNS_ENABLED=false` remains mandatory.

- Final local verification for this slice: `pnpm test:resend-webhook`, `pnpm test:campaign-delivery-policy`, `pnpm test:authorization` (277 assertions), `pnpm test:migration-checksum`, `pnpm typecheck`, targeted ESLint, `git diff --check`, and `pnpm build` all PASS. The build contains 103 routes, including `/api/webhooks/resend`. `scripts/test-email-integration.ts` also PASSed against the loopback local database and rolled back all fixture writes. No webhook callback, campaign send, test email, migration, staging operation or production operation was performed.


- Task 18 latest local status: implemented Resend Svix webhook verification/event ingestion, provider-event deduplication, recipient delivery metrics, one-click unsubscribe/List-Unsubscribe, permanent-bounce address suppression and complaint consent revocation. Campaign gate now requires provider configuration, explicit enablement, unsubscribe configuration and Resend webhook secret when Resend is selected. Focused webhook/unsubscribe/policy tests and 277 role assertions PASS; TypeScript, targeted ESLint and diff check PASS. Migration 0045 is pending; database-backed webhook persistence, live Resend callback and staging delivery remain INCOMPLETE/BLOCKED by migration checksum reconciliation. Campaign sending remains disabled. No email, migration, staging or production operation was performed.

- Final Task 18 build verification after the opaque unsubscribe-token and address-scoped suppression changes: `pnpm build` PASS, Next.js 16.5.2, 104 routes including `/api/webhooks/resend` and `/api/email/unsubscribe`. The local `.env.local` campaign flag is unset (default off); unsubscribe and Resend webhook secrets are not configured locally. Branch `staging/task-18-email-campaign-audit`; changes remain uncommitted and unpushed.


## Task 18 follow-up - isolated PostgreSQL webhook persistence test - 2026-12-24

- Extracted the Resend event transaction into `src/lib/email/persist-resend-event.ts`; the production route calls this shared implementation with the fixed `app` schema.
- Added `pnpm test:resend-webhook:db`, which uses the local app role's PostgreSQL TEMP privilege and a single connection's `pg_temp` tables. It exercises the same persistence function without creating a database/schema or touching persistent church data.
- PASS: insert/deduplication, recipient isolation, permanent and transient bounce behavior, address-scoped suppression, complaint and previous-complaint consent revocation/audit, previous-bounce suppression, and schema-identifier validation.
- PASS: webhook unit tests, isolated DB test, unsubscribe tests, campaign delivery policy, existing email consent integration, 277 authorization assertions, migration checksum normalization, TypeScript, targeted ESLint, diff check and Next.js production build (104 routes).
- The DB test does not certify migration 0045 or the deployed route against `app.email_campaign_events`; that table is absent until migration 0045 is safely applied. Local runtime account cannot create persistent schemas/databases, so the test deliberately uses temporary tables only.
- Migration reconciliation at 0024/0037, migration 0045 application, live Resend callback/domain verification, staging runtime grants and end-to-end staging delivery remain BLOCKED. No email was sent. Staging and production remain untouched.


## Migration recovery update - exact 0037 source recovered - 2026-12-24

- Found the original applied `0037_engagement_analytics.sql` in the local release-safety snapshot `fpct-ararat-city-church-release-safety-20261223-230039/untracked/database/migrations/`.
- PASS: SHA-256 of the recovered 1,300-byte file exactly matches the live ledger checksum `d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47`; ledger applied timestamp independently read as 2026-12-23T11:48:49.548Z.
- The tracked 0037 migration was not changed. Original 0024 SQL remains unrecovered; eight backups corroborate its ledger checksum and applied timestamp, but no exact SQL copy has been located.
- Remote Git history and targeted local filename searches produced no additional 0024 source. Migration execution remains BLOCKED at 0024. Do not modify the ledger, rewrite old migrations, or apply pending migrations until exact source recovery or a reviewed forward-only reconciliation decision.
- Read-only ledger inspection only. No database objects, staging or production resources were changed.


## Migration checksum compatibility follow-up - 2026-12-24

- Recovered 0037 was restored to the active migration path. Its exact raw applied-source hash matches the immutable ledger row; its canonical SQL hash is separately verified.
- The migration runner now has a narrow, named historical checksum compatibility entry for 0037. It accepts only the recorded legacy hash plus the verified canonical SQL hash; SQL edits, wrong migration names or wrong ledger hashes still fail. New migrations retain canonical hashing.
- PASS: migration checksum regression tests (including tamper rejection), TypeScript and targeted ESLint.
- Read-only migration status now remains blocked at 0024. No ledger, database schema, staging or production resources were changed.


## Migration 0024 recovery and reconciliation proposal - 2026-12-24

- Expanded local recovery search against the correct Windows profile: 47 unreachable Git blobs, 2,595 project/workspace text files, VS Code history, Antigravity workspace history and local AI/editor session logs. No exact 0024 source recovered. A Codex log and a temp SQL artifact were examined; both contained only the current tracked SQL (the temp copy had line breaks removed), not the original applied bytes.
- Fresh local `BEGIN READ ONLY` catalog audit confirms all expected 0024 table columns, constraints, functions, triggers, index, RLS policy and current runtime grants. This verifies current schema postconditions, not historical source identity.
- Added `docs/security/0024_FORWARD_ONLY_RECONCILIATION_PROPOSAL.md` describing a catalog-attested alternative that preserves the ledger and requires explicit review/approval. It is proposal-only; no 0024 allowlist entry, bypass, migration or ledger change was made.
- 0037 source is recovered and passes strict historical checksum compatibility. 0024 remains the sole migration-history blocker.
- Local database, staging and production were not modified.


## P1.1 public locale synchronization follow-up - 2026-12-24

- Fixed a locale-state mismatch on unprefixed public routes: `PublicSiteChrome` now publishes the resolved route/saved/default locale to page content and updates the document language whenever the resolved locale changes.
- Visitor and contact pages now subscribe to the same locale-change event instead of remaining Swahili when the saved/default locale is English.
- Removed visible English-only labels from Swahili homepage/about/ministries sections and fixed the `TAFakARI` copy typo. English footer tagline now remains English; Swahili footer tagline remains Swahili.
- Added regression assertions for saved/default locale propagation, visitor/contact locale updates and Swahili copy.
- PASS: public locale routing, visitor journey, encoding and responsive contract tests; TypeScript; targeted ESLint; Next.js production build (104 routes); `git diff --check`.
- Human Swahili editorial review, authenticated staging verification and manual browser/assistive-technology review remain outstanding. No deployment or database changes.
- Accessibility copy follow-up: the public home link and church-logo/community image alt text now follow the selected language. The final post-change production build also PASSed with 104 routes.


## P1.1 / P1.2 browser acceptance follow-up - 2026-12-24

- P1.1 final copy alignment: footer logo alternative text now follows the selected language as well as header logo and public home link. `pnpm test:public-locale`, targeted ESLint and TypeScript PASS.
- P1.2 real browser viewport run: `pnpm test:public-responsive:browser` PASSed 70 combinations across five public routes, nine light-theme widths (320, 375, 430, 640, 768, 1024, 1100, 1101, 1280) and five dark-theme widths (320, 640, 768, 1024, 1280). Zero horizontal overflow/theme failures.
- The 640 CSS-pixel viewport is the 200%-zoom-equivalent reflow check; it is not a claim that native browser zoom was manually operated.
- Added `pnpm test:public-accessibility:browser`. It PASSed on all 10 primary public routes (five Swahili + five English): one H1, banner/navigation/main/contentinfo landmarks, no unnamed visible links/buttons, no images missing alt attributes, and matching document language.
- `pnpm test:public-responsive` PASSes its reduced-motion, responsive rules and selected WCAG AA contrast-token assertions. Browser menu test PASSes Escape close, focus restoration, 44px+ controls and visible skip link. Analytics POSTs were blocked during browser tests; no test analytics were written.
- Remaining: real manual keyboard-only session and screen-reader/assistive-technology review, exhaustive rendered-state contrast review, human Swahili editorial sign-off and staging verification. Native 200% browser zoom now PASSes on all 10 public routes. P1.1/P1.2 remain IN PROGRESS; no deployment or database change.
- Final verification after the footer-alt change and browser-test integration: `pnpm typecheck` PASS; `pnpm build` PASS on Next.js 16.5.2 with all 104 routes generated; targeted ESLint and `git diff --check` PASS. `package.json` is valid UTF-8 without BOM. No temporary `.fpct-*` files remain.


## P1.4 local auth admin-surface hardening - 2026-12-24

- Audited Better Auth's generic admin plugin endpoints and all application references. The app uses only `auth.api.createUser` for invitation provisioning; generic impersonation, cross-user session administration, user deletion, direct password setting, email/phone setting, generic user update/get/list/ban and generic role setting were unused.
- `super_admin` now has only `user.create` and no generic admin session permissions. `church_admin` retains only `user.create` for the authorized invitation workflow. Generic account/impersonation/session endpoints fail permission checks. Role changes continue through the transactional audited church endpoint; own-session management remains through the separately guarded self-service route.
- PASS: authorization suite expanded to 299 assertions across eight roles; TypeScript; targeted ESLint; `git diff --check`.
- No auth migration, user/session mutation, staging call or production change. Evidence: `docs/security/AUTH_ADMIN_ENDPOINT_AUDIT.md`.
- Final production build after the P1.4 permission hardening: PASS, Next.js 16.5.2, 104 routes. `package.json` parses as valid UTF-8 JSON, no temporary `.fpct-*` files remain, and the branch/worktree were rechecked. Changes remain uncommitted/unpushed.


## P1.4 data-retention inventory - 2026-12-24

- Audited retention behavior in source and migrations. Confirmed 180-day purge for anonymous engagement events, 48-hour expiry for shared public API rate-limit counters, 24-hour event waitlist offers that transition to `expired` but are not erased, and a 12-hour logical auth session lifetime (physical expired-session cleanup not verified).
- No automated purge found for member/visitor records, prayer requests, pastoral cases/notes, discipleship, attendance, finance, audit logs, campaign recipients/events, notifications or media. Soft-delete/archive/expiry statuses do not equal erasure.
- Added `docs/security/DATA_RETENTION_INVENTORY.md` with category-by-category data inventory, current controls, policy decisions and a safe implementation sequence. It explicitly prohibits automatic deletion of pastoral, prayer, finance and audit records until category-specific approval/legal review.
- Read-only source/migration review only. No database queries, migrations, data deletion or staging/production changes. Retention policy remains pending church leadership and appropriate Tanzanian legal/accounting review.


## P1.4 security headers and CSP feasibility - 2026-12-24

- Confirmed baseline headers already apply to all routes: nosniff, DENY framing, strict-origin referrer, disabled camera/microphone/geolocation and no cross-domain policy. HSTS is production-only with one-year max-age. Existing `pnpm test:security-headers` protects the behavior.
- Source inventory found no app-authored script tags, HTML injection sinks, iframe or eval. External browser destinations are WhatsApp and Google Maps links; Resend is server-to-server. Media is served locally. A decorative CSS data-URI image and many inline React style attributes exist; Next hydration requires nonce propagation for a strict production CSP.
- Added `docs/security/SECURITY_HEADERS_CSP_AUDIT.md`. CSP remains deliberately deferred until per-request nonce support, style-attribute strategy and staging report-only testing are implemented. No header policy changed.
- Source-only review; no staging/production changes.

## P1.4 staff MFA feasibility audit - 2026-12-25

- Inspected the installed Better Auth 1.7.30 package and active auth configuration. The supported `two-factor` plugin is available with TOTP, backup codes and account-level failed-verification lockout; FPCT does not currently configure MFA.
- Recommended TOTP authenticator apps for privileged staff rather than email OTP, because email shares the password-reset/invitation mailbox dependency. Proposed coverage includes super-admin, church-admin, finance and pastoral roles, subject to leadership approval.
- Confirmed schema impact: `user.twoFactorEnabled` plus a `twoFactor` table for secret material, backup codes, verification state and lockout metadata. Adding the plugin before its migration is safely applied would risk runtime/schema mismatch.
- Added `docs/security/STAFF_MFA_FEASIBILITY_AUDIT.md` with rollout, recovery, enforcement and test requirements.
- Feasibility PASS; current MFA protection NOT IMPLEMENTED. Implementation deferred pending approved recovery/enforcement design and migration safety. The migration runner remains blocked by unresolved historical migration 0024.
- Read-only inspection and documentation only. No auth config, account, database, staging or production changes.
## P1.6 invitation workflow local review - 2026-12-25

- Reviewed the member invitation route, Better Auth password-reset callback, canonical public URL resolver and dedicated staging QA script.
- The route locks the member row and normalized email, rejects duplicate/conflicting/elevated accounts, provisions the member role, leaves email unverified until password-setup redemption, and records preparation/sent/failure audit events. Email delivery failure leaves a linked account that can be safely retried from the member record.
- PASS: `pnpm test:public-app-url`; `pnpm test:authorization` (299 assertions); `pnpm test:auth-rate-limit` (shared PostgreSQL counter behavior across independent Better Auth instances); `pnpm test:member-audit-policy`; `git diff --check`.
- The dedicated invitation workflow test was not run because it connects to staging, creates or updates a synthetic member/account, and sends a real password-setup email. It also requires the public custom domain, staging CA and approved staging credentials.
- Local source review and prerequisite tests PASS. End-to-end invitation delivery, password setup, first sign-in and staging cleanup remain BLOCKED pending explicit staging QA. No email, staging or production operation was performed.
## P1.4 API route access and public-surface audit - 2026-12-25

- Inventoried all 104 Next.js API route handlers. Static guard heuristics identified ten exceptions; manually reviewed all ten and classified each as Better Auth delegation, token-authenticated unsubscribe, minimal health probe, intentionally public read, gated registration preflight or signed Resend webhook. Public announcements still requires a session and permission.
- Reviewed the unauthenticated event registration and waitlist write paths: UUID validation, bounded JSON, shared trusted-IP limits, per-contact limits, confirmation-token limits and repository state/duplicate checks are present. Initial public account registration remains feature-flagged and readiness-gated. No public contact/prayer write endpoints exist.
- Added `docs/security/API_ROUTE_ACCESS_AUDIT.md`. The audit documents the limited health-probe disclosure and the remaining need to verify Vercel trusted client-IP header provenance on staging.
- `pnpm test:public-api-rate-limit` PASS against local PostgreSQL using a temporary isolated schema; test cleanup dropped the schema. It covers concurrent shared limits, bucket isolation, contact limits, window reset, spoofed/missing IP fail-closed behavior, database outage and HMAC-only stored keys. Expected simulated database-outage log appears during the passing test.
- Source inventory PASS; local rate-limit integration PASS. No endpoint invoked, no persistent local schema left, and no staging/production changes.
## P1.5 prayer-request privacy and self-service correction - 2026-12-25

- Review found that secretary and ministry-leader roles could submit prayer requests but could not read their own submissions. Added `prayer_requests.read_own` for those roles without granting broad `read` access.
- Updated the care workspace to load only the current staff member's own requests for own-only roles; ordinary members remain outside the admin care workspace. The repository's own-request query filters by `submitted_by` and suppresses internal response notes and assignment identity.
- Hardened create/update handlers with 8 KiB bounded JSON parsing and object validation. Sensitive GET/PATCH responses explicitly use private/no-store cache controls.
- Added route, role and repository-scope regression assertions. `pnpm test:authorization` PASS: 315 assertions across eight roles. `pnpm typecheck` PASS. `pnpm build` PASS (Next.js 16.5.2, 104 routes). Targeted ESLint PASS. `git diff --check` PASS.
- Added `docs/security/PRAYER_REQUEST_CONFIDENTIALITY_AUDIT.md`. Leadership policy approval and staging role verification remain outstanding. No migration, staging or production changes.
## P1.5 finance and authorization regression follow-up - 2026-12-25

- Re-ran `pnpm test:authorization`: PASS, 315 assertions across eight roles. Re-ran `git diff --check`: PASS (Git reports only expected Windows LF-to-CRLF notices).
- Ran `pnpm test:finance:periods` against the configured local PostgreSQL database: PASS, seven checks covering runtime grants, closed-period reversal behavior, blocking new cash giving/payment, immutable closed snapshots and rollback cleanup. The test's temporary records were rolled back; the explicit cleanup assertion confirmed zero retained period rows.
- Reviewed expense maker-checker-payer enforcement: the submitter cannot approve their own expense; the payer must differ from both submitter and approver; the database migration adds payer separation constraints. The finance officer's broad task permissions do not bypass per-record three-person separation.
- No migration was applied. Migration 0043 remains subject to the unresolved migration-history blocker. No staging or production access, data changes, emails, commits or pushes.
- Finance policy remains INCOMPLETE until leadership confirms at least three distinct authorized people (including backup/delegation arrangements) and staging completes an end-to-end expense workflow.

## P1.2 browser accessibility and responsive re-verification - 2026-12-25

- Started the local Next.js development server on port 3104 after confirming the earlier browser-test attempt had no server listening; the initial failed run was an environment/setup failure, not an application regression.
- `pnpm test:public-accessibility:browser`: PASS, 10 Swahili/English public routes. Each has one visible H1, banner/navigation/main/footer landmarks, named visible links/buttons, image alt attributes and the correct document language.
- `pnpm test:public-responsive:browser`: PASS, 70 viewport checks across five public routes in light/dark themes. Zero horizontal overflow/theme failures. Mobile menu opens/closes with Escape and restores focus; menu, links and language controls meet 44px targets; skip link is visible; desktop navigation breakpoint is correct.
- Analytics requests were blocked during browser checks. The 640 CSS-pixel viewport remains zoom-equivalent reflow coverage only, not native browser 200% zoom certification.
- Native 200% browser zoom now PASSes (see evidence below); full manual keyboard-only/screen-reader walkthrough, exhaustive contrast review and human Swahili editorial review remain INCOMPLETE. No staging/production changes.

## P1.2 keyboard-only browser traversal - 2026-12-25

- Added `scripts/test-public-keyboard-browser.mjs` and `pnpm test:public-keyboard:browser`.
- Ran against the optimized local production server, not Next.js development mode. PASS: all 230 visible focusable stops were visited across 10 Swahili/English public routes; every stop had an accessible name and visible `:focus-visible` indicator; no visible focusable controls were skipped; the first Tab reached the localized skip link.
- Mobile keyboard interaction PASS: Tab reaches the menu toggle, Enter opens the navigation, Tab moves to the first navigation link, Escape closes the menu and restores focus to the toggle.
- Analytics POST requests were blocked during the test. Test-only browser target closed with the test; local production server is stopped after QA.
- This is automated keyboard traversal coverage, not a full manual keyboard-only, screen-reader or assistive-technology sign-off. Native 200% browser zoom now PASSes (see evidence below); exhaustive contrast review remains INCOMPLETE. Staging and production untouched.

## P1.2 native browser 200% zoom acceptance - 2026-12-25

- Verified actual Microsoft Edge native page zoom at 200% in a dedicated temporary profile. Measured devicePixelRatio changed from 1.5 at baseline to 3.0 at 200%; CSS viewport narrowed from 1028px to 514px.
- PASS: all 10 public routes across Swahili and English retained one H1, correct document language, mobile menu toggle and collapsed desktop navigation. Root/body scroll widths matched available client width; no horizontal page scroll and no text range extended outside the viewport.
- Decorative section background pseudo-elements create contained internal overflow, but no text clipping or page-level overflow was observed. No CSS change was needed.
- Analytics writes were blocked. Dedicated Edge profile, temporary scripts and local production server were cleaned up. No staging or production operations.
- Native 200% browser zoom is now PASS. Remaining P1.2 gates: exhaustive contrast review, manual keyboard/screen-reader and assistive-technology review, human Swahili editorial review and staging acceptance.

## P1.2 rendered contrast audit - 2026-12-25

- Exploratory browser scan covered 10 Swahili/English public routes, 1280px and 390px viewports, and light/dark themes: 3,096 visible text samples.
- Result: 164 potential low-contrast pairs and 40 background-image/opacity cases the algorithm could not resolve. Representative candidates include active navigation 3.54:1, inactive language control 2.64:1, section label on forest green 1.71:1, schedule metadata 3.23:1 and intro paragraph 4.42:1. These are candidate findings, not confirmed unique defects; the method can misclassify image overlays and layered backgrounds.
- No temporary contrast CSS overrides were retained. The experiment was reverted because it did not clear the findings and several contexts required more precise background mapping.
- Added `docs/security/PUBLIC_CONTRAST_AUDIT.md`. Full rendered contrast acceptance remains INCOMPLETE; selected token tests are not a substitute for this review. No staging or production changes.
## P1.2 targeted rendered contrast follow-up - 2026-12-25

- Corrected public header metadata, inactive language control, active navigation, dark-section kickers and direction-card body text. Added explicit dark-theme counterparts. The scripture-section label was verified against its actual light rendered background and corrected separately.
- Added pnpm test:public-contrast and pnpm test:public-contrast:browser.
- PASS: seven color-pair assertions; 76 actual rendered samples across all 10 Swahili/English public routes in light and dark themes. No sampled WCAG AA contrast failures.
- PASS: public locale contract, public responsive contract, TypeScript and Next.js 16.5.2 production build (104 routes).
- P1.2 remains IN PROGRESS: 76 samples are targeted coverage, not exhaustive rendered-state certification. Forty exploratory image/opacity cases still require manual background verification; screen-reader/assistive-technology review, human Swahili sign-off and staging acceptance remain.
- No staging or production changes.

## P1.8 cron and email local regression - 2026-12-25

- PASS: campaign delivery policy, cron bearer auth, four-schedule configuration, transaction-scoped advisory lock concurrency/cleanup, cron observability and idempotency suites.
- PASS: unsubscribe and Resend webhook signature/persistence integration, including duplicate event handling, recipient mismatch rejection, bounce/complaint consent behavior and atomic audit rollback. Database integration used temporary tables only.
- PASS: TypeScript typecheck, targeted ESLint and git diff --check.
- BLOCKED: migration 0045/runtime grants, hosted Resend configuration, staging scheduled-run verification and controlled end-to-end email delivery. Campaign sending remains default-off. No staging/production changes or outbound email.


## P2.4 local CI quality gate foundation - 2026-12-25

- PASS: added `pnpm quality:ci` with 22 sequential checks: full source lint, TypeScript, workflow contract, focused public/rights/API/cron/email/security/migration/authorization/audit checks and the Next.js 16.5.2 production build (104 routes).
- PASS: added a pull-request/main/manual GitHub Actions quality workflow with pinned pnpm 12.10.0 and read-only permissions. Existing GitHub Pages workflow now runs the same gate before its build/deploy steps.
- PASS: fixed six existing Next.js internal-anchor lint errors; preserved native authenticated CSV download anchors. Fixed a date-dependent media-rights test fixture.
- PASS: full local `pnpm quality:ci` completed successfully; workflow contract confirms gate ordering. `git diff --check` PASS.
- INCOMPLETE: GitHub Actions has not yet been triggered remotely; core browser E2E flows and operational monitoring/alerts are not included yet. DB integration, staging and live-email tests remain excluded intentionally.
- No staging/production changes, migrations, real emails, deployment, commit or push.


## P2.1 permission-led navigation foundation - 2026-12-25

- Implemented the new activity-based navigation groups: People, Gatherings, Care, Publish, Money, Reports and Settings, with the dashboard as Today. Existing route permissions still control visibility; groups with no accessible destinations are hidden.
- Moved ministries under People, attendance under Gatherings, pastoral care and member requests under Care, content and communication under Publish, and automations under Settings. Finance remains permission-filtered.
- Website engagement is now restricted in the dashboard, navigation and direct page route to super_admin and church_admin; general eports.read alone no longer exposes website statistics.
- PASS: pnpm typecheck; targeted ESLint for admin layout/shell/dashboard; git diff --check. No permission grants, migrations, staging/production changes, commit or push.
- INCOMPLETE: role-specific task-first dashboard, due-today follow-up/approval/draft queues, member dashboard and usability validation. Events remain accessed through Publishing Studio because no dedicated events route exists.


### P2.1 daily task queue slice - 2026-12-25
- Added the first real task queue to the admin home: due/overdue visitor follow-ups, queried only for accounts with visitors.read. Displays up to five records, scheduled date and whether contact consent is present. Each item opens the visitor record; full queue links to the existing due filter.
- The dashboard uses the existing repository query and database rules. If the detailed queue cannot load, it displays an unavailable state, not a misleading empty queue. No migration, new permission or write operation.
- PASS: pnpm typecheck; targeted ESLint for dashboard server/client components; git diff --check. Browser role-by-role usability remains pending.
- INCOMPLETE: pastor care cases, secretary attendance/visitor tasks, ministry leader own-ministry work, finance approvals/month close, media drafts and member next gathering/notices. These require further source and permission mapping before they can safely be presented.

- 2026-12-25 pastoral-care slice: added a separate permission-gated dashboard query for active pastoral cases. It exposes only case number/type/priority/status/due date and aggregate count, never member identity, case summary, prayer text or private notes. Only existing `pastoral_care.read` holders load it. Query failure is distinct from an empty queue. No schema, permission or write changes; browser and database integration verification remain pending.

- 2026-12-25 secretary dashboard slice: added standard-only pending service request queue and upcoming open attendance session queue. The service queue excludes all pastoral-confidential requests and avoids personal/request-detail fields. Attendance shows only session metadata and aggregate counts. Both are gated by existing read permissions; failures are shown as unavailable. Database-backed and browser role verification remain pending.


### P2.1 ministry-leader dashboard scope slice - 2026-12-25
- Scoped the dashboard ministry query to the signed-in `ministry_leader` user using the existing active leader/assistant assignment filter in `listMinistries`. This prevents the dashboard ministry card from loading the church-wide ministry list for that role.
- Added a leader-specific assigned-ministries heading and aggregate activity counts. Empty assignment and query-unavailable states are distinct. The existing ministry workspace remains the destination and enforces its own user scope.
- No permission changes, migrations, personal member details, staging/production changes, commit or push. Database integration and browser role QA remain pending.


### P2.1 finance-officer dashboard queue slice - 2026-12-25
- Added an aggregate finance work queue for the `finance_officer` role: expenses awaiting independent approval and approved expenses awaiting payment.
- The query is permission-gated, excludes the officer's own submissions and excludes items they already approved from their payment queue. It exposes counts only, not donor/vendor/receipt or transaction-level data.
- No permission changes, schema migrations, staging/production changes, commit or push. Database integration and browser role QA remain pending.


### P2.1 church-administrator operations overview - 2026-12-25
- Added a super-admin/church-admin-only dashboard panel summarizing the latest recorded outcome for the four existing scheduled automations. It shows aggregate failed/partial/never-run counts and each job's sanitized status/timestamp, with a link to the existing automation workspace. It does not expose raw error text, automation result payloads, secrets, or configuration values.
- The history query runs only for super administrators and church administrators who also hold the existing settings.read permission. Other roles do not receive the data or panel. No permission grants, new health-check framework, schema changes, or writes.
- Query failure is distinct from a successful empty history. The panel reports history unavailable rather than interpreting missing data as healthy.
- Local type/lint/diff verification is recorded after execution. Database-backed and browser role verification remain pending; no staging or production activity.


### P2.1 role-specific publishing and member home overview - 2026-12-25
- Added a media-editor-only publishing queue on the admin dashboard using the existing sermon repository and `sermons.read` permission. It shows draft/published totals and up to five recent draft titles, with a link to the existing publishing studio. No new permission grants or data mutation.
- Added the next published gathering to the member home page, sourced from the existing public event listing and shown only when the user already has `events.read`. It excludes drafts and past events, and links to the member events area.
- Local type/lint/diff verification is recorded after execution. Database-backed and browser role verification remain pending; no staging or production activity.

### P2.2 semantic token foundation - 2026-12-25
- Introduced shared semantic color tokens for page, surface, border, text, muted text, brand, brand-on-brand and accent, with matching light/dark values.
- Rewired the admin shell's existing wm variables to those tokens. Existing light/dark color values are preserved; this is a foundation, not a visual redesign.
- Added display/interface font-family tokens as an inventory seam only. No external font dependency or font substitution was introduced.
- Scope deliberately excludes mass replacement of legacy hard-coded public/admin colors and CSS override cleanup. Those require page-by-page rendered verification to avoid regressions.
- P2.1 local role dashboard implementation is delivered across pastor, secretary, ministry leader, finance officer, media editor and member views. P2.1 release acceptance remains INCOMPLETE pending coordinated database-backed role and browser usability verification.
- No schema, permissions, data, staging, production, deployment, commit or push changes.
### P2.2 admin semantic-token adoption - 2026-12-25
- Migrated the admin sidebar/navigation, selected states, status surfaces, report/stat accents, links, progress indicators, form controls and table surfaces from repeated literal colors to the shared semantic tokens.
- Removed the duplicate dark-theme admin shell/sidebar overrides after the base shell and semantic token values were confirmed to provide the same light/dark values. Kept component-specific contrast colors where they are intentional (for example white text on the dark sidebar).
- Removed one duplicate submenu active-state rule; the later, more specific component rule remains authoritative.
- Preserved existing rendered color values. No layout, content, permission, schema or data changes.
- pnpm quality:ci and git diff --check are the required verification gates for this slice. Full rendered admin browser comparison remains INCOMPLETE.
### P2.2 public website semantic-token adoption - 2026-12-25
- Migrated shared public page, hero accent, pathway/resource cards, home callout, resource intro, public header navigation and footer surfaces to semantic FPCT public-role tokens.
- Added explicit light/dark token values for public page/surface/border/text/muted/link/accent, header/nav, hero treatment, card shadows, editorial panels, identity/connect sections and language controls. Token values match the existing CSS literals to preserve the current palette.
- Replaced duplicated dark-mode literals in the migrated public sections with semantic token references. Kept deliberate contrast literals for white text on dark hero/footer surfaces and translucent overlays.
- No layout, typography sizing, copy, content, permission, schema or data changes. No dependencies added.
- Local quality gate and diff checks are being run. Rendered visual comparison across desktop/mobile and light/dark remains INCOMPLETE until browser screenshots are reviewed.
- No staging, production, deployment, commit or push activity.

### P2.2 public website semantic-token adoption, continuation - 2026-12-25
- Extended the shared semantic palette into the active editorial homepage stylesheet (`globals.css`): page/surface, brand/deep brand, header/navigation, hero overlays, accent, borders, muted copy, section surfaces, editorial cards, footer and button states.
- Added exact-value role tokens for distinct editorial headings/copy, consent banner states and visitor-page contrast. Existing light/dark color values were preserved rather than collapsing subtly different colors into one generic token.
- Migrated remaining visitor information and analytics-consent component colors in `fpct-design-overrides.css`; preserved their original light and dark values, including button borders and image overlays.
- CSS import order is intentional: `globals.css` loads first and semantic tokens are declared by `fpct-design-overrides.css` before the rendered page rules consume them.
- Targeted checks: public responsive contract PASS; public contrast token tests PASS; all 88 referenced `--fpct-*` tokens resolve to declared tokens; `git diff --check` PASS.
- Full quality gate and browser viewport acceptance are being run. Screenshot-based visual comparison remains INCOMPLETE until rendered desktop/mobile light/dark captures are reviewed.
- No staging, production, deployment, commit or push activity.

### P2.2 public website semantic-token migration - verification outcome, 2026-12-25
- Final local `pnpm quality:ci`: PASS, 22 checks completed; ESLint, TypeScript, all repository policy contracts and optimized Next.js build passed; 104 routes generated.
- Public responsive/accessibility contract: PASS. Public contrast-token contract: PASS (8 foreground/background pairs). Token audit: 126 FPCT token declarations, 119 references, 0 undefined references. `git diff --check`: PASS.
- Browser responsive run exercised 70 viewport/page combinations. 15 dark-mode page reload checks were not accepted because `data-theme` was absent at measurement time; root/body scroll widths did not exceed viewport width in those reported cases. This is recorded as INCOMPLETE, not a pass. Visual screenshot comparison remains pending.
- The active homepage, resource, visitor, header/navigation, footer and analytics-consent styles now use FPCT semantic roles for their recurring palette values. Deliberate contrast whites, translucent overlays/shadows and some legacy/superseded CSS declarations remain literal by design or pending final inventory.
- No staging, production, deployment, commit or push activity.
- Final post-adjustment verification: `pnpm build` PASS (Next.js optimized build, 104 routes); public responsive and contrast contracts PASS; token reference audit PASS (126 declarations, 119 references, 0 undefined); `git diff --check` PASS.

### P2.2 public website semantic-token migration - production browser acceptance, 2026-12-25
- Local production server (port 3105, built app only): keyboard traversal PASS across 10 Swahili/English routes, 230 focus stops, 0 failures. Mobile menu opens, receives focus, closes with Escape, and restores focus to its trigger.
- Rendered contrast browser check PASS: 80 visible foreground/background samples across 10 routes and both themes meet WCAG AA.
- Responsive browser check on local production server PASS: 70 page/viewport combinations, 0 failures, including dark-mode persistence after full reload.
- Screenshot review completed for desktop and mobile at 1440px and 390px, light and dark. Main page content, hero, navigation, cards, footer and consent banner render in both themes. No obvious clipping, missing sections, or palette breakage found. This is a visual review, not a pixel-diff against an archived pre-migration baseline.
- Accessibility browser check PASS across 10 Swahili/English routes: one H1 and expected landmarks per page; no unnamed links/buttons or missing image alt text.
- The development-server keyboard run reported 31 false positives from the Next.js development portal. The same test on the production build passed with zero failures; no app workaround was added.
- No staging, production deployment, commit or push activity.
- Follow-up homepage token slice: remaining on-brand text, border, caption, hover and approach-heading colors migrated to semantic roles. Token audit now reports 139 declarations, 134 references, zero undefined references.
- Final post-slice verification: `pnpm quality:ci` PASS (22 checks, optimized build, 104 routes); production browser responsive PASS (70/70), keyboard PASS (10 routes, 230 focus stops, 0 failures), rendered contrast PASS (80 samples, WCAG AA). Desktop/mobile screenshots recaptured in light and dark; no visible palette/layout regression found.

### P2.2 public semantic-token migration and visual acceptance - final local QA, 2026-12-25
- Homepage public palette now uses semantic roles for on-brand text, captions, kickers, borders, hover surfaces and primary CTA surface/text. Values were preserved where the migration was intended to be visual-only; the dark-mode primary CTA explicitly retains its cream surface and dark-green text for readable contrast.
- Mobile-only visual defects found during screenshot inspection were corrected: the analytics-consent copy no longer retains a 360px flex basis when stacked, the hero background layer now fills the full hero height, and its decorative photo caption is hidden on mobile to avoid colliding with the hero footer.
- `pnpm quality:ci` PASS: 22 checks, lint, TypeScript, policy contracts and optimized Next.js production build; 104 routes generated.
- Final `pnpm build` PASS after the last mobile hero adjustment. Final production browser suite PASS: 70 responsive viewport checks, zero failures; 230 keyboard focus stops across 10 Swahili/English routes, zero failures; mobile navigation opens/closes with Escape and restores trigger focus.
- Final rendered contrast browser test PASS: 80 visible samples across 10 routes and both themes meet WCAG AA. Static token contrast test expanded to 10 foreground/background pairs, including the light/dark hero primary CTA, PASS.
- Screenshot/DOM review: mobile hero art and hero have matching heights; decorative caption no longer overlaps hero copy/footer; consent panel is 187px at 390x844 rather than 448px; screenshot review completed for desktop and mobile light/dark. No pixel-diff baseline was archived, so pixel-identical rendering is not claimed.
- Public accessibility browser check PASS across 10 Swahili/English routes: one H1 and expected landmarks per page; no unnamed links/buttons or missing image alt text.
- No staging, production deployment, commit or push activity. Local test server is stopped after QA.

## Evidence added 2026-12-25 - P2.3 page-state recovery slice

- Added a branded root not-found page and a locale-segment not-found page for the public /sw and /en route family. Unknown locale-prefixed routes retain the correct HTTP 404 status.
- Added route-level and root-level error boundaries with retry and home actions. Exception messages, stack traces and digest values are not rendered to users.
- Added responsive state styles using shared public semantic tokens, including light/dark theme support and mobile-stacked actions.
- Added pnpm test:page-states to the unified quality gate.
- Verification: page-state contract PASS; TypeScript PASS; targeted ESLint PASS; Next.js 16.5.2 production build PASS (104 routes); git diff --check PASS. Full pnpm quality:ci passed 23 checks before the final locale-segment 404 refinement; after that refinement, the affected files and full production build were re-run successfully.
- Production-server HTTP smoke: /p2-3-missing-page-qa, /sw/p2-3-missing-page-qa and /en/p2-3-missing-page-qa all returned HTTP 404 and the branded fallback HTML. The not-found fallback copy currently defaults to Swahili even on an unknown /en path; locale-specific 404 copy is a follow-up, not claimed complete.
- Scope boundary: this completes only the first P2.3 slice. Server-side pagination/search/filtering, mobile-friendly list rendering and consistent loading/empty/success/failure states remain INCOMPLETE.
- No staging, production, database, migration, deployment, commit or push activity. Local QA server stopped after verification.


## Evidence added 2026-12-25 - P2.3 visitor directory pagination

- Replaced the admin visitor directory's fixed 250-row query with a separate paginated repository query. It returns 25 records per page, applies search/status/due filters before counting and fetching, clamps page size to 100, and uses bound LIMIT/OFFSET parameters.
- Added a total filtered-record count and an independent global due-follow-up count so the dashboard summary does not shrink to the current page's records.
- Added Previous/Next navigation that preserves the current search, status and follow-up filters. The existing visitor GET API retains its legacy response shape and is not changed by this UI slice.
- Added a visitor pagination source contract to the quality gate. Page-state and visitor pagination contract tests, TypeScript, targeted ESLint and git diff --check PASS.
- No schema or permission changes. Database-backed multi-page fixture verification and phone-specific table rendering remain INCOMPLETE. No staging or production access.


## Verification update 2026-12-25 - unified quality gate

- After adding the visitor pagination contract, the complete pnpm quality:ci gate passed: 24/24 checks, including source lint, TypeScript, existing security/authorization/public contracts, both new page-state and visitor-pagination contracts, and the optimized Next.js build (104 routes).
- This confirms local compilation and static contracts only. It does not replace authenticated browser testing or database-backed page-2 fixture verification.


## Evidence added 2026-12-25 - P2.3 media library pagination

- Added a dedicated admin media repository query with a 24-item page, a hard maximum page size of 100, bound LIMIT/OFFSET parameters, and clamped page numbers. The existing listMedia() function and public/private media API response contracts remain unchanged.
- The publishing studio now reads the requested media page from its URL, renders bilingual Previous/Next links, and displays the true total public-resource count rather than counting only the visible page.
- The media pagination source contract is registered in the unified quality gate.
- Verification: media pagination contract PASS; TypeScript PASS; targeted ESLint PASS; full pnpm quality:ci PASS (25/25 checks), including optimized Next.js build and 104 generated routes; git diff --check PASS.
- Not yet verified against a multi-page database fixture or authenticated browser session. No staging or production changes, schema/migration changes, deployment, commit or push.


## Evidence added 2026-12-25 - P2.3 publication library pagination

- Added a dedicated admin publications query with 24 items per page, page-size hard cap of 100, bound LIMIT/OFFSET parameters, and page clamping. The existing listSermons() and authenticated/public API contracts remain unchanged.
- The publishing studio now reads an independent sermonPage query parameter and renders bilingual Previous/Next navigation for publications. The published-content KPI now counts all published sermons rather than only the current page.
- Media and publications have independent page parameters, so navigating one library does not alter the other library's selected page.
- Added a publication pagination source contract to the unified quality gate.
- Verification: media pagination contract PASS; sermon pagination contract PASS; TypeScript PASS; targeted ESLint PASS; full pnpm quality:ci PASS (26/26 checks), including optimized Next.js build (104 routes); git diff --check PASS.
- No multi-page database fixture or authenticated browser verification yet. No staging/production changes, schema or migration changes, deployment, commit or push.


### Finance ledger pagination (2026-12-25)
- Added bounded database-backed pagination for giving and expense registers in the admin finance workspace (25 rows per page, page size capped at 100, total counts, and page clamping).
- Giving and expense page parameters are independent and each navigation link preserves the other register's current page.
- Existing unpaginated repository functions and API/export contracts remain available and unchanged.
- Verification: targeted TypeScript check PASS; targeted ESLint PASS; `git diff --check` PASS; unified `pnpm quality:ci` PASS (26 checks, including optimized Next.js production build and all 104 static pages).
- Not yet verified: multi-page database fixture behavior and authenticated browser interaction. No staging, production, migrations, deployment, commit, or push.


### Attendance session pagination (2026-12-26)
- Replaced the admin attendance session directory's capped 200-row read with a dedicated database-backed page query (25 sessions/page, page size capped at 100, total count, and page clamping).
- Search by session title/reference is applied to both count and page queries. Bilingual previous/next links preserve the active search term.
- Stale-session expiry and audit behavior remain invoked before listing. Existing `listAttendanceSessions()` function and other repository/API contracts remain unchanged.
- Added `test:attendance-pagination` to the unified quality gate.
- Verification: attendance pagination contract PASS; targeted ESLint PASS; TypeScript PASS; `git diff --check` PASS; unified quality gate PASS (27 checks), including optimized Next.js production build and 104/104 static pages.
- Not yet verified: real multi-page database fixture and authenticated browser interaction. No staging, production, migrations, deployment, commit, or push.


### P2.3 follow-up - member service request history pagination (2026-12-26)
- Member request history now uses a dedicated server-side page query (25 records per page, bounded to 100), a total count, deterministic newest-first ordering, and clamped page numbers.
- Both count and page queries are constrained by the authenticated submitter's user ID. Existing member session and `service_requests.create` permission gates remain in place; the member-facing query does not select staff-only notes, assignee identity, or staff workflow fields.
- Added bilingual Previous/Next navigation and preserved the existing request-type query parameter. Existing unpaginated repository method remains available for the API contract.
- Added a focused privacy/pagination source contract to `quality:ci`. Database fixture and authenticated member browser verification remain pending for the final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.4 follow-up - member attendance history pagination (2026-12-26)
- Replaced the member attendance page's fixed latest-100 display with a dedicated server-side page query (25 rows per page, capped at 100), total count, stable newest-first ordering and page clamping.
- Both count and page queries are restricted to the linked member ID and exclude cancelled sessions. The route retains its authenticated session and `attendance.read_own` permission checks.
- The latest-attendance summary remains the actual latest record across all pages, not merely the first record on the currently viewed page. Added bilingual Previous/Next navigation.
- Existing `getMemberAttendanceHistory` remains available; no API contract or schema changed. Added a focused source contract test to `quality:ci`.
- Database fixtures and authenticated member browser verification remain pending for the final verification batch.
- No migration, staging, production, deployment, commit or push activity.


### P2.4 follow-up - member prayer request history pagination (2026-12-26)
- Replaced the member prayer page's fixed latest-300 history query with a dedicated server-side page query (25 records per page, capped at 100), total count, deterministic newest-first ordering and page clamping.
- Both count and page queries are constrained by the authenticated submitter's user ID. The member query selects only request details and member-visible responses; it excludes staff response notes, assignment identity and staff-only workflow fields.
- The existing member session and prayer-request permission gate remain in place. Added bilingual Previous/Next navigation; the existing staff-facing prayer queue query remains unchanged.
- Added a focused privacy/pagination source contract to quality:ci. Database fixtures and authenticated member browser verification remain pending for the final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.4 follow-up - member events and registration history pagination (2026-12-26)
- Replaced the fixed latest-100 upcoming event list and latest-100 member registration history with independent database-backed pages (12 rows each), full matching totals, stable ordering and page clamping.
- Upcoming-event count uses the same published/future/registration-required filters as the page query. Registration-history count and page query are both scoped to the linked member; the event list retains the existing active-member lookup, authenticated session and `events.register_own` permission gate.
- The two page parameters are independent, and each navigation link preserves the other list's current page. Event registration, capacity, waitlist and confirmation workflows are unchanged.
- Added a source contract to `quality:ci`. Database fixtures and authenticated browser verification remain pending for the final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### Member notification history pagination (2026-12-26)
- Replaced the fixed latest-100 member notification read with a database-backed page query: 25 records per page, maximum 100, full count, clamped page, and stable newest-first ordering.
- All, unread, and read filters are applied in SQL before pagination. Both count and page queries are scoped to the authenticated recipient user ID; the unread badge count is calculated across the full recipient dataset.
- Member notification page preserves the selected filter across pagination. Mark-read and mark-all actions refresh server-backed counts and page results; existing API permission checks remain unchanged.
- Added `test:member-notification-pagination` to the package scripts and CI quality gate.
- Static contract test, TypeScript, source ESLint, diff check, and full `pnpm quality:ci` passed. The quality gate completed all 32 checks, including the optimized Next.js build and 104/104 static page generation. Database fixtures and authenticated browser verification remain pending in the coordinated final verification batch.
- No staging, production, migrations, deployment, commit, or push.


### P2.3 follow-up - mobile member and visitor directories (2026-12-26)
- Added compact mobile-first record cards to the admin member and visitor directories; desktop table layouts remain available from the `sm` breakpoint upward.
- Mobile cards retain the existing profile links, record identifiers, status, contact details, visit/join dates, next follow-up and contact-consent warning. Existing search, filters, pagination, permissions and server-side data queries are unchanged.
- Targeted ESLint, TypeScript and `git diff --check` passed. Full quality gate and responsive authenticated browser verification remain pending in the coordinated final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile attendance directory (2026-12-26)
- Added a compact mobile card layout for attendance sessions with session title/reference, translated type, date, attendance count, status, and permission-aware register/import links. Existing desktop table remains at the `sm` breakpoint and above.
- Existing server-side pagination, search, permission checks, export filters, and empty/unavailable states are unchanged.
- Targeted ESLint, TypeScript and `git diff --check` passed across the attendance, member and visitor directory pages. Responsive authenticated browser verification and the full quality gate remain pending in the final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile attendance register (2026-12-26)
- Added mobile attendee cards to the attendance session register, showing attendee name/type, reference and localized check-in timestamp. Desktop table remains available at the `sm` breakpoint and above.
- Existing scoped attendance access, visitor-visibility permission, check-in workflow and empty state remain unchanged.
- Targeted ESLint, TypeScript and `git diff --check` passed for the attendance directory, register and member/visitor directory changes; responsive authenticated browser verification remains pending.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - shared admin loading and error states (2026-12-26)
- Added a shared admin-segment loading skeleton with bilingual status text and accessible busy/live-region semantics.
- Added a bilingual admin error boundary with a retry action and a route back to the admin workspace. It does not expose exception messages, stack traces or internal identifiers.
- Existing route-level not-found handling and module-specific empty/unavailable states remain unchanged.
- Targeted ESLint, TypeScript, production build and browser recovery verification remain to be completed in the coordinated final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile event registration roster (2026-12-26)
- Added mobile registration cards with attendee name, current status, available contact detail and the same permission-checked present/cancel actions. Desktop roster table remains available from the `sm` breakpoint upward.
- Existing load-more pagination and update API workflow remain unchanged. Inline failures now use an accessible alert region.
- Targeted ESLint, TypeScript, production build and responsive authenticated browser verification remain in the coordinated final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile event waitlist (2026-12-26)
- Added compact mobile waitlist cards showing attendee, queue position, status, contact, offer email delivery status and expiry, plus the existing permission-checked remove action. Desktop table remains available at the `sm` breakpoint and above.
- Existing API calls, status rules, cancellation workflow and empty state are unchanged.
- Targeted ESLint, TypeScript and `git diff --check` passed across the mobile directory/register/roster/waitlist and admin loading/error changes. Full quality gate and authenticated responsive browser verification remain pending after the latest waitlist edit.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile finance audit and member attendance history (2026-12-26)
- Finance audit now renders compact mobile entries with translated action/resource, timestamp, actor, record reference and the same safe metadata summary; desktop table and filter/pagination behavior remain unchanged.
- Member profile attendance history now renders mobile cards with service/event, venue, date, session reference and check-in time; desktop table remains available from the `sm` breakpoint upward.
- Targeted ESLint, TypeScript and `git diff --check` passed for the finance audit, member-profile attendance, waitlist and mobile directory/register changes. Full quality gate after these latest edits and authenticated responsive browser verification remain pending.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile attendance report ranking (2026-12-26)
- The most-frequent-member attendance ranking now uses compact mobile cards with member name, member number and attendance count. The desktop table and report calculations are unchanged.
- Targeted ESLint, TypeScript and `git diff --check` passed for the attendance report, finance audit, member-profile attendance, waitlist and the previously updated mobile directory/register views. Full quality gate after these latest edits and authenticated responsive browser verification remain pending.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile audit history and giving ledger (2026-12-26)
- General audit history now has mobile cards for action, resource, actor, timestamp, record reference and the existing safe metadata summary. Sensitive pastoral content remains excluded as before; desktop table and filters/pagination are unchanged.
- Giving register now has mobile cards for reference/date, amount, donor, fund, payment method/status and the same permission-checked reversal workflow. Desktop table remains available at `sm` and above.
- Targeted ESLint, TypeScript and `git diff --check` passed for the audit history and giving ledger mobile views. No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - mobile reports and finance trend (2026-12-26)
- Church reports now render ministry activity and monthly delivery records as responsive mobile cards, retaining the desktop tables and the existing email masking/status information. Mobile empty states are preserved.
- Leadership monthly-recipient management now renders mobile cards with recipient identity, active/paused status and the same pause/reactivate action; desktop table retained.
- Finance monthly movement now renders monthly giving, paid expenses and net totals as mobile cards; desktop table retained.
- Targeted ESLint, TypeScript and `git diff --check` passed for responsive audit, finance, church reports and monthly-recipient views. No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - dashboard member cards and responsive recipient form (2026-12-26)
- Dashboard recent-member list now renders compact mobile cards with contact, membership state, member number, join date and the existing profile link; desktop table retained.
- Monthly recipient form now uses an auto-fitting grid so fields do not force a fixed three-column layout on narrow screens.
- Targeted ESLint, TypeScript and `git diff --check` passed across the responsive dashboard, audit, finance, reports, attendance, member, visitor, event roster and admin boundary changes. Full quality gate and authenticated responsive browser verification remain pending as the final batch.
- No schema/migration, staging, production, deployment, commit or push activity.


### P2.3 coordinated verification update (2026-12-26)
- Full `pnpm quality:ci`: PASS, 33 checks completed after adding the admin responsive regression contract. Source lint and TypeScript passed; optimized Next.js production build compiled successfully and generated all 104 static pages.
- Local public responsive browser suite: PASS, 70 viewport checks across Swahili public routes and light/dark themes; zero horizontal-overflow/theme failures. Mobile menu open/close, keyboard Escape, 44px targets, skip link and desktop navigation checks passed. Analytics write requests were blocked during the test.
- Authenticated admin mobile/desktop browser verification remains BLOCKED: the local app had no admin session/database test fixture available. Staging and production were intentionally not accessed. Do not mark P2.3 fully browser-verified until an authorized local/staging test session is available.
- The local development server was started only for the public browser suite and its port 3104 listener is no longer active. No migrations, staging, production, deployment, commit or push activity.


### P2.4 admin responsive regression contract (2026-12-26)
- Added `scripts/test-admin-responsive-views.mjs` and registered it as `test:admin-responsive-views` in `package.json` and `scripts/run-quality-gate.mjs`.
- The contract checks 13 admin views for mobile card/list markup and retained desktop presentation, verifies responsive publication/resource card grids, and checks accessible admin loading/error boundary semantics.
- Focused contract, ESLint, TypeScript and `git diff --check`: PASS. Full `pnpm quality:ci`: PASS, 33 checks completed; optimized Next.js build generated all 104 static pages. Existing media/publication studio already uses responsive card grids, so no duplicate mobile layout was added.
- No database, migration, staging, production, deployment, commit or push activity.


### P2.4 admin responsive regression contract - verification (2026-12-26)
- `test:admin-responsive-views`: PASS. It verifies 13 admin mobile/desktop view pairs, responsive publishing/resource card grids, and accessible loading/error state semantics.
- Full `pnpm quality:ci`: PASS, 33 checks; lint, TypeScript and optimized Next.js production build passed, with 104/104 static pages generated.
- Authenticated admin browser verification remains BLOCKED pending an authorized local admin session/test database. Public responsive browser suite remains PASS (70 viewport/theme checks). No staging or production access.


### P2.3 follow-up - locale-aware 404 copy (2026-12-26)
- The locale-segment 404 fallback now detects the active `/en` or `/sw` route using the router's locale params and renders the matching heading, explanation and home link. The global/root fallback remains Swahili; the existing semantic layout and error boundaries are unchanged.
- Extended `test:page-states` to assert both languages and their correct home destinations. Focused page-state contract, targeted ESLint, TypeScript, optimized Next.js build (104/104 static pages) and `git diff --check`: PASS.
- Local production-browser verification: PASS. Direct unknown `/en/*` and `/sw/*` routes both returned HTTP 404; after hydration, the correct localized copy and matching `/en` or `/sw` home link rendered. Temporary test server and script were removed.
- The full 33-check `pnpm quality:ci` passed immediately before the final locale-param refinement; the focused checks and production build were rerun after that refinement. No database, migration, staging, production, deployment, commit or push activity.


### P2.3 follow-up - admin announcement history pagination (2026-12-26)
- Replaced the communication workspace's administrator announcement-history 200-row ceiling with a dedicated database-backed page query: 25 rows by default, hard cap 100, full matching count, page clamping and deterministic newest-first ordering.
- Added bilingual Previous/Next navigation and total/page indicators. Only users who already hold announcement-create access receive the full administrative history and page controls; read-only users retain the existing personalized announcement query. Existing `listAnnouncements()` and the authenticated API response contract remain unchanged.
- Added `test:announcement-pagination` to package scripts and the unified quality gate. Focused contract, targeted ESLint, TypeScript and `git diff --check`: PASS. Full `pnpm quality:ci`: PASS, 34 checks, including optimized Next.js production build and 104/104 static pages.
- Database multi-page fixture and authenticated browser verification remain pending for the coordinated final QA batch. No schema/migration, staging, production, deployment, commit or push activity.


### P2.4 follow-up - ministry activity history pagination (2026-12-26)
- Replaced the ministry detail activity history's fixed latest-100 query with a database-backed page of 20 records, a full per-ministry count, page clamping, and deterministic newest-first ordering.
- Added bilingual Previous/Next navigation and retained the existing activity edit, attendance-register, and create workflows. The ministry read permission and ministry-leader scope checks remain in the server route.
- Added `test:ministry-activity-pagination` to package scripts and the unified quality gate. Database fixture and authenticated browser verification remain pending for the coordinated final QA batch.
- No schema/migration, staging, production, deployment, commit, or push activity.


### P2.4 follow-up - admin service request queue pagination (2026-12-26)
- Replaced the admin service request queue's fixed latest-300 read with database-backed pages of 25, bounded to 100, full filtered counts, page clamping, and deterministic priority/newest ordering.
- Moved request search, status filtering, and request-type filtering into parameterized SQL. Filters persist across Previous/Next navigation. Queue summary counts remain scoped to the user's readable request set.
- Preserved assigned-only visibility, pastoral confidentiality restrictions, review/assignment permissions, member notifications, and request status transitions.
- Added `test:admin-service-request-pagination` to package scripts and the unified quality gate. Database fixture and authenticated browser verification remain pending for the coordinated final QA batch.
- No schema/migration, staging, production, deployment, commit, or push activity.


### P2.4 follow-up - audit and visitor pagination boundaries (2026-12-26)
- Audit history continues to use filtered database pagination (50 rows per page). Requested page numbers are now clamped to the actual filtered page count, preventing empty out-of-range pages.
- Visitor directory and follow-up queries now use visitor ID as a final deterministic sort key when follow-up, visit, and creation dates tie. Due-follow-up totals remain independently counted across the full active visitor set.
- Added `test:audit-visitor-pagination-boundaries` to package scripts and the unified quality gate.
- The super-admin orphaned-invitation review queue's former latest-100 cap has been replaced with 25-row database pagination. Database fixture and authenticated browser verification remain pending.
- No schema/migration, staging, production, deployment, commit, or push activity.


### P2.4 follow-up - orphaned invitation review pagination (2026-12-26)
- Replaced the super-admin unlinked invitation review queue's fixed latest-100 read with database-backed pagination at 25 rows per page.
- Added a full matching count, bounded page-number parsing and clamping, and deterministic newest-first ordering by `created_at DESC, id DESC`.
- Added independent `orphanPage` navigation. Moving between review pages preserves the audit-history page and current audit filters; moving between audit pages preserves the current orphan-review page.
- The queue remains visible only to `super_admin`. It remains review-only: no account deletion or cleanup action was introduced.
- Expanded the audit/visitor pagination regression contract to cover count, bounded query, ordering, page clamping, and role gate.
- Focused contract, ESLint, TypeScript, and `git diff --check` passed. Full quality gate passed (37/37), including the optimized Next.js build (104/104 static pages). Database fixtures and authenticated browser verification remain pending.
- No schema/migration, staging, production, deployment, commit, or push activity.


## 2026-12-26 - Member announcement history pagination

- Replaced the member-facing announcements page's fixed latest-200 query with a dedicated database-backed page query (20 announcements per page), full matching count, stable newest-first ordering and bounded page-number parsing/clamping.
- Both count and page queries share the exact published/current visibility and audience predicate. Ministry-targeted announcements remain visible only to active members with a current active assignment in one of the targeted active ministries; general announcements remain available to the active member audience.
- Added Swahili Previous/Next navigation and visible range/total/page indicators. Existing authenticated API response and its legacy list method remain unchanged to avoid breaking clients.
- Added `test:member-announcement-pagination` to the unified quality gate. Focused contract, ESLint, TypeScript and `git diff --check`: PASS. Full `pnpm quality:ci`: PASS, 38 checks including optimized Next.js build and 104/104 static pages.
- Database-backed multi-page fixtures and authenticated member browser verification remain pending for the coordinated final QA batch. No schema/migration, staging, production or deployment activity.


### P2.4 follow-up - pastoral case request body protection (2026-12-26)
- Pastoral case creation now uses the shared bounded JSON reader with an 8 KiB request limit, matching the existing prayer-request endpoint. Oversized bodies return HTTP 413; malformed or empty/non-object bodies are rejected before validation or database work.
- Existing authentication, pastoral-care create permission, case field validation, assigned-staff authorization and transactional creation flow are unchanged.
- Extended `test:public-api-body-limit` to assert the pastoral-case endpoint uses the shared reader and no longer calls unbounded `request.json()`. Focused contract, ESLint, TypeScript and `git diff --check`: PASS. Full quality gate remains pending.
- No schema/migration, database fixture, staging, production or deployment activity.


### P2.4 follow-up - discipleship mutation request protection (2026-12-26)
- Discipleship pathway creation and member enrollment now use the shared bounded JSON reader with an 8 KiB request limit. Malformed, empty and non-object payloads are rejected before business logic; oversized bodies return HTTP 413.
- Enrollment notes are now limited to 2,000 characters, matching the pathway description limit and preventing oversized free-text values from reaching persistence. Existing permission checks, mentor authorization, duplicate-enrollment handling and transactional repository flow remain unchanged.
- Extended `test:public-api-body-limit` to cover both endpoints and enrollment-note validation. Focused contract, ESLint, TypeScript and `git diff --check`: PASS. Full quality gate is not rerun because the immediately preceding full gate passed and this change is isolated to these two handlers plus the existing regression test.
- No schema/migration, database fixture, staging, production or deployment activity.


### P2.4 follow-up - complete pastoral-care mutation body limits (2026-12-26)
- Applied the shared 8 KiB bounded JSON reader to the remaining pastoral-care mutation handlers: case status updates, pastoral notes, discipleship enrollment status changes and discipleship check-ins. Together with the previously hardened create/update handlers, all JSON mutation routes under `/api/care` now reject oversized, malformed, empty and non-object payloads before business logic.
- Preserved the existing UUID checks, role/permission gates, pastoral-note visibility restrictions, case-team access checks, status validation, staff/mentor authorization and repository transaction behavior.
- Expanded `test:public-api-body-limit` to assert bounded parsing across every pastoral-care and discipleship mutation endpoint. Focused contract, ESLint, TypeScript and `git diff --check`: PASS. Full quality gate is not rerun for this isolated continuation; the immediately preceding full gate passed 38/38.
- No schema/migration, database fixture, staging, production or deployment activity.


### P2.4 follow-up - service-request mutation body limits (2026-12-26)
- Member service-request submission and staff status/assignment updates now use the shared bounded JSON reader with a 16 KiB ceiling. Oversized bodies return HTTP 413; malformed, empty and non-object bodies are rejected before request validation or repository operations.
- Existing authentication, create/cancel/review/assignment permissions, own-request cancellation rules, note limits, active-member requirement, status-transition checks and pastoral visibility restrictions are unchanged.
- Extended `test:public-api-body-limit` to cover both service-request mutation endpoints. Focused regression test, ESLint, TypeScript and `git diff --check`: PASS. Full quality gate not rerun for this isolated endpoint pair; most recent full gate passed 38/38 before these follow-up changes.
- No schema/migration, database fixture, staging, production or deployment activity.


### P2.4 follow-up - member password and session mutation body limits (2026-12-26)
- Self-service password changes and session revocation now use the shared bounded JSON reader with an 8 KiB ceiling. Oversized, malformed or unreadable payloads are rejected before invoking Better Auth operations.
- Existing own-profile permission, password length/current-password checks, other-session revocation behavior, current-session protection and audit logging remain unchanged.
- Extended `test:public-api-body-limit` to cover both member security endpoints. Focused regression test, ESLint, TypeScript and `git diff --check`: PASS.
- No schema/migration, database fixture, staging, production or deployment activity.

### P2.2 semantic CSS token migration continuation - 2026-12-26
- Replaced the remaining active public-homepage color literals in `globals.css` with existing or newly named FPCT semantic tokens: announcement foreground, header hairline shadow, responsive approach divider and shared form accent. Token values preserve the original computed colors.
- Migrated all arbitrary hexadecimal color utility classes from the four admin visitor screens (directory, create, import and detail) to semantic visitor roles or existing FPCT roles. Added exact-value visitor tokens; no markup, spacing, copy, data or workflow changes.
- Migrated analytics-consent banner shadow and accept-button foreground to dedicated semantic tokens. Existing light/dark consent colors and component behavior remain unchanged.
- Static audit: zero arbitrary color utility classes remain in the four visitor screens; no literal color declarations remain in the active public-homepage tokenized section or consent component styles. Focused public contrast, responsive and visitor journey contracts, targeted ESLint, TypeScript and `git diff --check`: PASS. Full `pnpm quality:ci`: PASS, 38 checks completed; ESLint, TypeScript, policy contracts and optimized Next.js build passed, with 104/104 static pages generated.
- No staging, production, database, deployment or migration activity.
### P2.2 follow-up - admin dashboard component semantic color tokens (2026-12-26)
- Migrated the remaining literal colors in the dashboard's shared table-link, quick-link icon, footer accent and empty-state rules to named FPCT admin semantic tokens.
- Migrated dark-theme dashboard icon surfaces, progress track, table heading, active status and language-selection colors to dedicated dark semantic tokens. Each token preserves the exact prior hex value; no layout, content, interaction or workflow changes.
- Added `test:admin-semantic-tokens` and included it in `pnpm quality:ci`. Focused token contract PASS. Full quality gate is running for the combined local CSS-token work.
- The wider P2.2 migration remains IN PROGRESS; the 1,027 arbitrary color utility classes across admin modules are an inventory, not all part of this isolated slice. No staging, production, database, migration or deployment activity.
### P2.2 follow-up - engagement analytics semantic color tokens (2026-12-26)
- Migrated the admin engagement analytics page and client chart/panels from arbitrary hexadecimal utility colors to dedicated FPCT analytics semantic tokens. This includes surface, borders, headings, labels, body copy, controls, links, chart bars and dividers.
- Every new token retains the exact previous hex value; no content, layout, query, export, permission or analytics behavior changed. The analytics module remains super-admin/church-admin gated, with export permission unchanged.
- Extended `test:admin-semantic-tokens` to assert all analytics token values and reject arbitrary hex utility classes in both analytics page files. Focused token contract PASS; targeted ESLint PASS; TypeScript PASS; `git diff --check` PASS; full `pnpm quality:ci` PASS with 39 checks, including source ESLint, TypeScript and optimized Next.js build (104/104 static pages).
- No staging, production, database, migration, deployment or commit/push activity.

### P2.2 follow-up - attendance directory semantic color tokens (2026-12-26)
- Migrated the attendance directory page's literal color utilities to 28 named FPCT attendance semantic tokens, preserving each original hex value. Scope is only `/admin/attendance`; reports, session creation and CSV import remain separate slices.
- No query, pagination, role/permission, export, session status, check-in or record behavior changed. The new contract asserts all 28 values and rejects remaining hex literals in the directory page.
- `test:admin-semantic-tokens`, targeted ESLint, TypeScript and `git diff --check`: PASS. No browser visual check; no database, staging, production or deployment operations.

### P2.2 follow-up - attendance reports semantic color tokens (2026-12-26)
- Migrated the attendance reports page to the existing attendance semantic palette, adding one muted chart-label token. All 20 token roles used by the reports page retain the exact original color values; no report query, calculation, data scope, role gate or interpretation copy changed.
- Focused semantic-token test, targeted ESLint, TypeScript and `git diff --check` PASS. Full `pnpm quality:ci` PASS: all 39 checks, source ESLint, TypeScript, migration and authorization contracts, optimized Next.js build and 104/104 static pages. The report-specific regression assertion was added immediately after that gate and verified separately.
- No browser visual QA, staging, production, database, migration or deployment activity.

### P2.2 follow-up - attendance session creation page (2026-12-26)
- Reused the shared attendance semantic tokens for the new-session page, removing its six remaining literal color utilities. The page remains bilingual and its server-side `attendance:update` permission gate, Dar es Salaam date calculation and `AttendanceSessionForm` behavior are unchanged.
- Session creation page is a styling-only migration. Focused semantic-token regression, targeted ESLint, TypeScript and `git diff --check` PASS. No hex color literals remain on the session creation page.
- No browser, staging, production or database actions.

### P2.2 follow-up - attendance CSV import selection page (2026-12-26)
- Replaced the import-session selection page's nine literal color utilities with shared attendance semantic tokens. The page's `attendance:record` authorization, session selection and import navigation remain unchanged.
- Focused semantic-token regression, targeted ESLint, TypeScript and `git diff --check` PASS. No hex color literals remain on the CSV import selection page. No browser, staging, production or database actions.

### P2.2 follow-up - attendance register and CSV import workflow (2026-12-26)
- Migrated the attendance register, session CSV import page and CSV import component to shared attendance semantic tokens. Added two upload-surface tokens retaining their original values. Existing red/green status utility classes remain semantic state colors, not arbitrary hex literals.
- No attendance authorization, ministry-leader scoping, record loading, check-in, export, session-close, CSV validation, duplicate detection or atomic import behavior changed. Focused token contract, targeted ESLint, TypeScript and `git diff --check` PASS. Attendance directory-wide scan confirms zero hex literals across all attendance TS/TSX files.
- No browser, staging, production or database actions.

### P2.2 follow-up - ministry workspace semantic colors (2026-12-26)
- Migrated the ministry directory, create form and CSV selection page to 17 ministry-specific semantic tokens. Original hex values are preserved exactly, including active/inactive status colors, hover borders and form controls.
- Styling-only change. Ministry read/create/export permission gates, ministry-leader scoping, dashboard counts, CSV endpoint/template, form fields and submission behavior remain unchanged. Focused regression, targeted ESLint, TypeScript and `git diff --check` PASS. Directory-wide ministry scan confirms zero hex literals across ministry TS/TSX files.
- No staging, production, database or migration actions.

### P2.2 follow-up - pastoral care and service request workspace headers (2026-12-26)
- Migrated the shared page/header palette in pastoral care and service request workspaces to six admin-workspace semantic tokens. Exact original colors preserved.
- Styling-only change. Pastoral access logging, sensitive-record permission gates, service-request assignment/review scopes and pagination are untouched. Focused token contract, targeted ESLint, TypeScript and `git diff --check` PASS. Directory-wide scan confirms zero hex literals in ministry TS/TSX files.
- No staging, production, database or workflow changes.
- Care and service request workspace semantic token contract, targeted ESLint, TypeScript and `git diff --check`: PASS. Zero remaining hex color literals in the two page shells; sensitive scopes, access audit, assignment and review workflows unchanged.

## Evidence added 2026-12-26 - P2.2 audit history semantic-token slice

- Migrated the audit history page's remaining arbitrary hexadecimal Tailwind color utilities to shared administrative, public-border and status tokens; added dedicated tokens for the original action background (#263b30) and audit table-heading (#f1f2ec) values.
- Original palette values are preserved. No query, authorization, audit visibility, pagination, or data-handling behavior was changed.
- Added regression assertions to scripts/test-admin-semantic-tokens.mjs for the audit page and its token references.
- Local focused semantic-token regression, targeted lint, TypeScript and git diff --check are the verification gates for this slice; browser visual QA and staging remain separate.
- P2.2 remains IN PROGRESS because other admin modules still contain legacy color literals and manual visual/theme review remains outstanding.
## Evidence added 2026-12-26 - P2.2 church settings semantic-token slice

- Migrated the church settings page and form to shared workspace tokens plus three settings-specific semantic tokens for field labels, control borders and disabled controls.
- Original color values are preserved. No settings fields, permission checks, validation, save behavior, or audit logging were changed.
- Added focused regression assertions for both settings files to scripts/test-admin-semantic-tokens.mjs.
- P2.2 remains IN PROGRESS; this styling-only change is not a browser/theme visual sign-off.
## Evidence added 2026-12-26 - P2.2 automation status semantic-token slice

- Migrated the automation status page's remaining arbitrary hexadecimal utilities to shared workspace, border and muted tokens plus dedicated heading, schedule-copy, success-status and idle-status tokens.
- Original palette values and all automation schedules, status logic, permissions, links and read-only behavior are unchanged.
- Added regression assertions for automation token values and the absence of arbitrary hexadecimal color utilities.
- P2.2 remains IN PROGRESS pending the remaining admin modules and manual visual/theme review.
## Evidence added 2026-12-26 - P2.2 ministry reports workspace semantic-token slice

- Migrated MinistryReportsWorkspace arbitrary hexadecimal Tailwind color utilities to existing ministry tokens and dedicated ministry-report semantic tokens. All original color values are retained.
- Scope is styling only: report draft/submission/review actions, metrics, goal trends, role gates, validation and API requests were not changed.
- Added regression assertions for all ministry-report token values and the absence of arbitrary hexadecimal color utility classes.
- Other report delivery and summary components remain for later slices; P2.2 remains IN PROGRESS pending remaining modules and browser/theme visual review.
## Evidence added 2026-12-26 - P2.2 reports summary semantic-token slice

- Migrated the reports summary page's remaining arbitrary hexadecimal Tailwind color utilities to existing ministry muted/back-link tokens and a dedicated report-delivery error token.
- Report calculations, finance visibility gates, export permissions, delivery status display and recipient privacy masking were not changed.
- Added regression assertions for the error token and absence of arbitrary hexadecimal color utility classes.
## Evidence added 2026-12-26 - P2.2 monthly report recipients semantic-token slice

- Replaced inline literal colors in MonthlyRecipients with semantic tokens while retaining the existing admin CSS-variable overrides and their exact fallback colors.
- Recipient creation, pause/reactivate actions, API requests, validation, permissions and audit retention behavior are unchanged.
- Added regression assertions for recipient input, action, success and error colors.
## Evidence added 2026-12-26 - P2.2 communication workspace semantic-token slice

- Migrated communication dashboard, announcement and email-campaign workspace, campaign draft editor and uncertain-delivery retry controls to existing shared admin tokens plus six communication-specific semantic tokens.
- Original palette values are preserved. Announcement targeting, campaign consent safeguards, disabled sending state, delivery tracking, retry actions, role checks and API behavior were not changed.
- Added regression assertions for all communication screens and the six dedicated token values.
- P2.2 remains IN PROGRESS pending the larger remaining admin modules and browser/theme visual review.
## Evidence added 2026-12-26 - P2.2 finance audit history semantic-token slice

- Migrated the finance audit history page's remaining hexadecimal color utilities to shared workspace, ministry, attendance-status and audit tokens plus two finance-audit-specific border tokens.
- Audit queries, filters, pagination, event visibility and record data are unchanged. This slice does not change finance approvals, payments, reversals or reconciliation.
- Added regression assertions for the two dedicated tokens and the absence of arbitrary hexadecimal color utility classes.
### 2026-12-26 finance workspace semantic-token slice
- Migrated `FinanceCsvImport.tsx` and `FinancePeriodControls.tsx` from arbitrary hexadecimal Tailwind color utilities to finance semantic tokens while retaining the exact prior palette.
- Kept CSV validation/import requests, all-or-nothing behavior, reconciliation calculations, independent review, period close safeguards, permissions and APIs unchanged. No finance verification functionality was added.
- Extended `scripts/test-admin-semantic-tokens.mjs` with source-level palette and workflow regression checks.
- This is a styling-only local change. Browser/theme visual QA remains outstanding; P2.2 remains IN PROGRESS.

### 2026-12-26 finance workspace semantic-token slice
- Migrated the giving and expense workspace, report presentation, receipt recovery controls, and pagination styling to finance semantic tokens. Original color values are retained.
- Kept contribution recording, expense submission/approval/payment, receipt recovery, reversals, exports, pagination and permission checks unchanged. No finance record verification workflow was introduced.
- Added regression assertions for the workspace palette and key workflow markers. Browser/theme visual QA remains outstanding; P2.2 remains IN PROGRESS.

### 2026-12-26 finance shell and CSV landing-page token migration
- Migrated the finance overview shell and both giving/expense CSV import landing pages to the existing shared administrative semantic tokens. All previous rendered color values are reused without palette changes.
- Preserved page layout, copy, navigation destinations, authorization checks, importer component wiring, and finance import behavior.
- Added regression coverage for all three pages, original token values, permission guard presence and importer destinations. Browser visual QA remains outstanding; P2.2 remains IN PROGRESS.

- 2026-12-26 P2.2 content forms slice: migrated content CSV import landing, event creation, publication creation, event report editor and publication edit form to existing shared admin/ministry semantic tokens plus one content action token. Original color values retained. Workflow regression coverage added; browser/theme visual QA remains outstanding.

- 2026-12-26 P2.2 Content Studio semantic-token migration: migrated remaining dashboard, media management, event registration roster and waitlist color utilities to existing semantic tokens or new exact-value content tokens. Recursive regression coverage checks zero remaining arbitrary hex utilities and preserves export, upload, rights, visibility, recovery, deletion, registration and waitlist wiring. Local checks only; browser visual QA remains outstanding.

### 2026-12-26 Members workspace semantic-token migration
- Migrated member directory, member profile, registration and CSV import presentation colors to shared semantic tokens or exact-value member-specific tokens. Original rendered color values are preserved.
- Kept member permission gates, directory search/status filters, pagination, CSV import/export, profile portal status, attendance history, registration and account-invitation wiring unchanged.
- Extended the semantic-token regression suite to enforce zero arbitrary hexadecimal color utilities in all four member workspace files and check key workflow wiring.
- Local source-level validation only; browser light/dark visual QA remains outstanding.

### 2026-12-26 Shared Admin Studio semantic-token migration
- Migrated shared dashboard member highlights, the reusable domain CSV importer, and admin error/loading states to shared semantic tokens or exact-value admin tokens. Existing palette values are unchanged.
- Preserved dashboard member visibility/navigation, CSV validation and atomic import actions, error retry/workspace navigation, and loading accessibility behavior.
- Added regression checks for all four shared components and their key workflow wiring. Browser visual QA remains outstanding.

### 2026-12-26 Admin Studio global CSS semantic-token migration
- Replaced literal color values in the shared admin shell, dashboard, navigation, status indicators, authentication screen, report panels and print styles with exact-value `--fpct-admin-wm-*` semantic tokens.
- Kept all 33 original color values unchanged, including the existing dark-mode palette and print-specific colors. No selectors, dimensions, layout rules, responsive breakpoints or interactions were changed.
- Extended regression coverage to reject hard-coded hexadecimal colors in the Admin Studio global CSS block and verify representative light/dark, auth and print tokens.
- Browser visual QA remains outstanding; no staging or production changes were made.


### P2.3 - ministry directory pagination (2026-12-26)
- /admin/ministries now uses a dedicated 24-item server-side query with bounded name/number search, a filtered total count, deterministic ordering and page clamping.
- Existing ministry-leader scoping and read/create/import/export permission gates are preserved. Dashboard and API callers continue using the unchanged legacy list function.
- Regression contract, existing ministry activity pagination contract, targeted ESLint, TypeScript, package JSON parse and git diff --check: PASS.
- Database-backed multi-page fixture and authenticated browser verification: INCOMPLETE. No staging or production resources touched.


### P2.3 - admin event calendar pagination (2026-12-26)
- Content Studio upcoming events and event archive now use independent 10-row database pages, full section counts, page clamping and deterministic ordering.
- Page navigation preserves the other Content Studio section positions. Legacy event list/API/member dashboard contracts and event workflows remain unchanged.
- Admin event pagination regression, existing member event pagination regression, targeted ESLint, TypeScript and git diff --check: PASS. Added the regression to quality:ci.
- Database fixture and authenticated browser verification: INCOMPLETE. Staging and production untouched.


### P2.3 - email campaign history pagination (2026-12-26)
- Communication Studio campaign history now uses independent 25-row server-side pages, full campaign totals, clamped page requests and stable ordering. Recipient delivery metrics remain aggregated per campaign.
- Bilingual Previous/Next navigation preserves the announcement page and selected Email tab. Existing send safeguards, recipient cap, draft editing, uncertain-delivery retry and legacy list function remain unchanged.
- Regression contract added to `quality:ci`. Campaign and announcement pagination contracts, targeted ESLint, TypeScript, package JSON and diff checks: PASS.
- Database fixture and authenticated browser verification: INCOMPLETE. Staging/production untouched; no commit or push.

## P0.1 public resource exposure re-verification - 2026-12-26

- Quarantine integrity: 10/10 SHA-256 hashes PASS; no restoration.
- Current public tree: 16 files, no publication/document formats; no tracked publication files under public/.
- Removed the empty legacy static resource renderer and blocked the public media API from listing assets referenced as the church logo/favicon.
- test:public-resource-rights, targeted ESLint, TypeScript and git diff --check PASS. Production build pending.
- Rights-holder review, logo ownership approval and staging media inventory remain outstanding. No staging or production changes.

## CSP nonce rollout implementation - 2026-12-26

- Added `src/proxy.ts` using the Next.js 16 proxy request pipeline. On Vercel Preview only, it creates a fresh 18-byte cryptographic nonce per page request, forwards a nonce-bearing `Content-Security-Policy` request header for Next.js script nonce extraction, and returns the matching policy as `Content-Security-Policy-Report-Only`. API routes, Next static/image internals and dotted static-file paths are excluded.
- Added a focused policy builder: `default-src 'self'`; nonce-based `script-src` and `style-src`; narrowly scoped `style-src-attr 'unsafe-inline'` for existing React dynamic style attributes; local/data/blob image handling; same-origin connections; and object/base/form/frame restrictions. No `unsafe-eval`, no inline script allowance, and no third-party browser origins were added.
- Root layout is explicitly dynamic because per-request nonces cannot be applied to statically prerendered HTML. This moves app pages to request-time rendering and adds `private, no-store` to preview HTML responses. Measure preview latency before deciding whether to retain this trade-off.
- CSP is deliberately **preview-only and report-only**. Production receives no CSP from this proxy until preview browser violations are reviewed and the policy is approved. No reporting collector is configured; violations are currently observable in browser developer tools during QA. Do not treat this as an enforced policy.
- Verification: `pnpm run test:security-csp`, `pnpm run test:security-headers`, TypeScript, targeted ESLint, `git diff --check`, and optimized Next.js 16.5.2 build PASS. Local preview-mode HTTP smoke: homepage and login returned HTTP 200 with report-only CSP and matching per-request nonces on generated scripts. The admin request also carried the nonce, but returned HTTP 500 because the existing local database is missing Better Auth `rateLimit` (migration 0040 is unapplied); this is an unrelated pre-existing local migration blocker, not an admin CSP pass.
- No database migration, staging, production, deployment, commit or push. P1.4 remains IN PROGRESS pending preview browser violation review, reporting/monitoring decision, approved inline-style strategy, staff MFA, legal/privacy/retention policy and staging authorization verification.

### CSP local multi-route follow-up - 2026-12-26

- Repeated the preview-mode production-server smoke after the initial nonce check. Homepage, login, Swahili Visit/Contact and English Visit/Contact each returned HTTP 200 with a report-only policy, a matching nonce on every generated script tag, and `Cache-Control: private, no-store`.
- All six responses had distinct nonces; no generated script was missing its request nonce. No inline style elements were emitted on these routes, so the temporary `style-src-attr` exception remains only for React style attributes, not `<style>` blocks.
- The admin route remains excluded from PASS because the local database still lacks Better Auth `rateLimit`; it returned HTTP 500 while CSP propagation itself was present. Do not resolve by bypassing migration 0040 / migration-history safeguards.
- Local server stopped. No deployment, staging, production, database, commit or push actions.

## 2026-12-26 - P2.3 pastoral care pagination
- Care workspace prayer requests and pastoral cases now use separate 20-row server-side pages with full counts, clamping and deterministic sort keys.
- Existing permission gates, prayer ownership/confidentiality scopes, hidden internal fields for own-request views, and actor-scoped case-team note visibility are retained. Audit records include page and full total.
- Focused regression contract is registered in `quality:ci`. Database-backed pagination fixtures and authenticated browser verification are still outstanding.

## 2026-12-26 - P2.3 pastoral care pagination
- Care workspace prayer requests and pastoral cases now use separate 20-row server-side pages with full counts, clamping and deterministic sort keys.
- Existing permission gates, prayer ownership/confidentiality scopes, hidden internal fields for own-request views, and actor-scoped case-team note visibility are retained. Audit records include page and full total.
- Focused regression contract is registered in `quality:ci`. Database-backed pagination fixtures and authenticated browser verification are still outstanding.

## 2026-12-26 - P2.2 dashboard semantic color verification
- Confirmed dashboard light/dark semantic tokens and CSS selectors are already implemented in the working tree. The dedicated semantic-token regression passes; the latest complete quality gate passed 44 checks including production build.
- Manual browser visual/theme review remains outstanding. No dashboard logic or access behavior changed.

### P2.2 follow-up - ministry detail workspace semantic-token migration (2026-12-26)
- Migrated the ministry detail route and interactive workspace to shared ministry semantic tokens. Added exact-value tokens for the remaining metric surfaces, separators, action borders, quiet copy and removal/status feedback colors.
- Original rendered palette values are preserved. Ministry read/update/manage-team permission checks, ministry-leader scope, assignment lifecycle, activity create/edit, attendance-register creation, activity pagination and API requests were not changed.
- Extended `scripts/test-admin-semantic-tokens.mjs` to verify token values, absence of hexadecimal literals in both detail files and preservation of key workflow/permission wiring.
- Focused semantic-token regression, targeted ESLint, TypeScript and `git diff --check`: PASS. Manual light/dark browser review remains outstanding; P2.2 remains IN PROGRESS.
- No database, staging, production, deployment, commit or push actions.

### P2.2 follow-up - service request review workspace semantic tokens (2026-12-26)
- Migrated the admin service-request review workspace's status cards, filters, request details, confidentiality badges, decision-note panel, review form, feedback and pagination colors to dedicated semantic tokens.
- Added exact-value tokens for all 17 original color literals. No hexadecimal color literals remain in `ServiceRequestWorkspace.tsx`.
- Preserved review/assignment permission gates, pastoral confidentiality badge and role-filtered assignee options, member-facing decision note, staff-only note, permitted status transitions, PATCH endpoint, notifications, search filters and pagination.
- Focused semantic-token regression PASS, targeted ESLint PASS, TypeScript PASS, and `git diff --check` PASS. No browser/theme visual review or database/staging verification performed.
- No database, staging, production, deployment, commit or push actions.
### P2.2 follow-up - pastoral care workspace semantic colors (2026-12-26)
- Migrated the prayer request, confidential pastoral case and discipleship workspace color literals to 20 dedicated FPCT semantic roles. Each token preserves the exact existing color; no theme redesign or color flattening was introduced.
- Kept prayer/case/discipleship permission gates, pastoral confidentiality, member-visible responses versus internal notes, case-note visibility, API actions and independent pagination unchanged.
- Added token-value, no-hex and workflow-preservation assertions to `test:admin-semantic-tokens`.
- Local focused semantic-token test, targeted ESLint, TypeScript and diff checks are being verified. Browser light/dark review remains pending; no database, staging, production or deployment changes.
### P2.2 follow-up - member create/edit form semantic colors (2026-12-26)
- Migrated `MemberForm.tsx` to 11 dedicated semantic color roles, preserving the original field, section, helper and action colors exactly.
- Preserved create/edit POST/PATCH behavior, invitation-on-eligible-create behavior, private emergency-contact and staff-note visibility gate, member field mapping, error/success feedback and navigation/refresh.
- Extended the semantic-token regression test with exact token-value, no-hex and member-form workflow assertions.
- Local focused regression, ESLint, TypeScript and diff checks are being verified. Consolidated browser light/dark QA remains outstanding; no staging, production or deployment changes.

- P2.2 member account security, invitation and verified-account linking styling migrated to 23 exact-value semantic tokens. Semantic-token regression, targeted ESLint, TypeScript and diff checks PASS. No staging/production or Git operations.

- P2.2 member account claim page migrated to 15 exact-value semantic tokens. Semantic regression suite (31 groups), targeted ESLint, TypeScript and diff checks PASS. No staging/production or Git operations.

- P2.2 member role manager and sign-out styling migrated to nine exact-value semantic tokens. Semantic regression suite (32 groups), targeted ESLint, TypeScript and diff checks PASS. No staging/production or Git operations.

- P2.2 member self-profile styling migrated to 13 exact-value semantic tokens. Semantic regression suite (33 groups), targeted ESLint, TypeScript and diff checks PASS. No staging/production or Git operations.

## 2026-12-26 - Ministry report reviewer pagination
- Reviewer report history now uses database-backed pages of 25 (hard maximum 100), a full count, clamped page numbers and deterministic ordering. Reviewer role and reports-read permission gates remain server-side.
- Added bilingual page navigation and a regression contract in the unified quality gate. Ministry-leader report scope, editing and goal-trend data path remain unchanged.
- Focused regression, targeted ESLint, TypeScript and diff checks passed. Database fixture and authenticated browser verification are outstanding; staging and production were not accessed.

- Scope limitation: reviewer queue cap removed; ministry-leader own-report history still has its legacy 500-row cap because it also supplies current-report hydration and goal-trend calculations. Separate that context before removing the leader-history cap.

## 2026-12-26 - Ministry leader report history pagination
- Ministry leader report history now uses 25-row server-side pages with full counts, page clamping and deterministic ordering, scoped to active leader/assistant-leader assignments and active membership.
- Selected-period editable report data and submitted/approved goal trends are fetched separately from history. Goal trends retain the latest 12 points per goal/unit; drafts are excluded. History navigation does not reset the current report or trends.
- Reviewer flow remains unchanged. Pagination regression, targeted ESLint, TypeScript and full quality gate PASS (45 checks, optimized production build, 56 static pages). No remaining legacy unpaged list call sites.
- Database multi-page fixture and authenticated browser verification remain outstanding. No schema/migration, staging, production, deployment, commit or push.


## 2026-12-26 - P2.4 privacy-safe operational event logging

- Added src/lib/observability/operational-events.ts with allowlisted JSON events for scheduled-job failures and Resend webhook database/persistence failures.
- Replaced raw error-object logging in the four scheduled-job handlers and Resend webhook handler. The event schema excludes error messages/stacks, request headers, provider payloads, email addresses, member identifiers and pastoral content.
- Added test:operational-events to quality:ci. The test verifies event schema/timestamp and proves unexpected Error/request fields are not serialized.
- This is structured application logging only. Hosted alert delivery, log retention/monitoring provider, database/storage health probes, browser E2E and live alert demonstration remain INCOMPLETE. No external provider configured; no database, migration, staging, production, deployment, commit or push.


- Verification update (2026-12-26): focused operational-event test PASS; targeted ESLint PASS; TypeScript PASS; package JSON validation PASS; git diff --check PASS; full pnpm quality:ci PASS (46 checks, optimized Next.js 16.5.2 build, 56 static pages). No staging/production access, DB writes, migrations, deployment, commit or push.


### P2.4 follow-up - email campaign and media storage operational events (2026-12-26)

- Extended the allowlisted operational event schema with email campaign delivery failures (recipient attempt and campaign execution) and media storage failures (upload, download, quarantine, restore, delete, visibility and listing).
- Campaign recipient attempts and uncaught campaign execution failures now emit stable events without campaign IDs, recipient addresses, provider errors or message contents. Supabase storage errors and local filesystem upload/download/quarantine/restore/delete failures emit media events without object names, filenames, credentials or raw errors. Failed media quarantine cleanup and automatic restoration are also recorded.
- Expanded the operational-event regression test to verify both new event families, their source integrations, structured schema and exclusion of injected sensitive fields. Existing delivery, consent, retry, quarantine and reconciliation behavior is unchanged.
- Monitoring remains log-event emission only. Hosted log retention, alert routing/thresholds, health probes, live failure injection and browser E2E remain INCOMPLETE; no monitoring vendor or credentials were selected or configured.
- Local-only. No database writes, migrations, staging, production, email sends, deployment, commit or push.


- Verification update (2026-12-26): operational-event regression PASS for cron, webhook, campaign and media event families, including source-integration assertions and sensitive-field exclusion. Targeted ESLint PASS; TypeScript PASS; full pnpm quality:ci PASS (46 checks, optimized Next.js 16.5.2 build, 56 static pages). No staging/production access, DB writes, migrations, email sends, deployment, commit or push.


### P2.4 follow-up - database and media storage readiness probes (2026-12-26)

- Extended GET /api/health to check database connectivity and media storage readiness in parallel. Supabase mode verifies the storage API is reachable and both configured public/private buckets exist; local mode verifies the media directory is accessible or that the application working directory can create it.
- The endpoint returns HTTP 200 only when both dependencies are healthy and HTTP 503 with a minimal degraded status otherwise. Database/storage probe failures emit allowlisted health_check_failed events. No credentials, bucket names, SQL errors, file paths or object metadata are returned to callers.
- Regression contract now checks health-route integration, required bucket checks, local directory access checks and safe operational event schema. This does not yet prove real Supabase credentials/bucket connectivity, live database outage handling, probe timeout behavior or hosted monitoring/alert delivery.
- Local-only. No external storage request, database write, migration, staging, production, deployment, commit or push.

### P2.4 controlled health-probe failure tests (2026-12-26)
- Health dependency evaluation is now injectable and independently testable without real infrastructure. Added coverage for healthy, database-down, media-storage-down and dual-failure states, including HTTP status mapping and privacy-safe event emission.
- Tests use local promise stubs only; they do not connect to PostgreSQL or Supabase. Hosted connectivity, timeout behavior, alert routing and retention remain unverified.
- Verification update (2026-12-26): full local `pnpm quality:ci` PASS (47 checks); optimized production build completed and generated all 56 static pages. Focused health/operational tests, targeted ESLint, TypeScript and `git diff --check` PASS. No hosted health probes or alert delivery were exercised.

### P2.4 provider-neutral alert contract (2026-12-26)
- Added pure operational alert planning with fixed safe summaries, explicit infrastructure/scheduled-operations/communications/content-operations routes, severity classification and stable event/operation deduplication keys (15-minute provider hint).
- Added local tests for routing, severity, repeat/different incident identities and exclusion of injected personal/provider data. No alert delivery or network calls are made.
- Provider adapter, notification dispatch/retries, retention policy and live alert delivery remain pending provider approval and credentials. Durable incident state and cooldown deduplication are implemented in the follow-up below.
- Initial verification (2026-12-26): operational alert, event logging and health failure tests PASS; full `pnpm quality:ci` PASS (48 checks), including optimized production build. Provider delivery remains unconfigured and unverified.


### P2.4 follow-up - durable operational alert incident deduplication (2026-12-26)
- Added migration `0047_operational_alert_incidents.sql` for a privacy-minimal incident ledger with one row per stable event/operation key, first/last occurrence timestamps, occurrence count, open/resolved state, and last successful notification timestamp.
- Added a PostgreSQL upsert repository. Repeated occurrences reuse the same incident row and increment its count; recurrence reopens resolved incidents. The notification cooldown is evaluated against persisted `last_notified_at`, and that timestamp is advanced only after a caller confirms an external notification was sent.
- Added explicit resolve and notification-mark operations. Cron, webhook, campaign, media and health failure paths now persist their allowlisted events through the application runtime role; persistence is best-effort and never replaces the original application failure. This is durable incident/deduplication state only: no provider delivery, automatic notification dispatch, retry worker, or live alert integration is introduced.
- The table stores only allowlisted event/operation identity, routing/severity and operational timestamps. It does not store member/recipient IDs, request bodies, provider payloads, exception text, tokens, filenames or message content. RLS and least-privilege runtime grants are added for the local app and an existing staging runtime role; no staging access was used.
- Added `test:operational-alerts:db`, guarded to `127.0.0.1:fpct_ararat_city_church_local` and the least-privilege `fpct_local_app` runtime role. It exercises the real event-persistence wrapper and RLS/grants; fixtures run inside a transaction and roll back.
- Migration and database verification are restricted to the local FPCT test database. No staging/production, email provider, deployment, commit or push activity.
- Verification (2026-12-26): migration dry-run executed inside a rollback transaction; migration runner applied only 0047 to the local database; read-only migration status confirms 47 applied and 0 pending. The database integration suite passed under `fpct_local_app`, including RLS/ACL, persistence, deduplication, cooldown, resolve/reopen and rollback checks. A final count confirmed 0 incident fixture rows remain.
- Full `pnpm quality:ci`: PASS, 48 checks; source lint, TypeScript and optimized Next.js production build passed (56/56 static pages). Focused operational alert/event/health tests and database integration tests PASS. No staging/production, provider delivery, deployment, commit or push.


### P2.4 follow-up - restricted super-admin incident history and manual resolution (2026-12-26)
- Added a dedicated `/admin/operations/alerts` history view, reachable from the automation workspace only for `super_admin`. The page independently enforces the role, and the resolution API repeats the authorization check server-side.
- Added open/resolved/all filters, bounded 25-row pages, deterministic open-first ordering, occurrence counts, first/last seen timestamps, notification eligibility/cooldown state and last-notified history. UI now distinguishes notification eligibility from confirmed delivery history; it does not imply that a provider is configured or that a notification was sent.
- Manual resolution requires browser confirmation and a POST. The API locks the open incident row, resolves it and writes the `operational_alert.resolved` audit event in one database transaction. Repeated resolution attempts are rejected; subsequent recurrence reopens the incident through the existing deduplicating upsert.
- No external notification provider was selected or configured. No staging/production access, deployment, email send, commit or push.
- Verification (2026-12-26): incident UI contract PASS; operational alert contract PASS; local database integration PASS under `fpct_local_app` with all fixtures rolled back; targeted ESLint PASS; TypeScript PASS; `git diff --check` PASS. Browser-based authenticated interaction and staging/production verification remain pending.


### P2.4 incident console browser QA follow-up (2026-12-26)
- Browser QA uncovered and fixed a status-filter navigation defect: each Open/Resolved/All tab now targets its selected status and resets pagination to page one. Added a regression assertion for the tab target.
- Added a Chrome DevTools Protocol browser smoke test against the local development server. PASS: unauthenticated navigation to the incident console redirects to the real sign-in form; unauthenticated POST to the resolution API returns 401 with the expected authentication error.
- The local development server used only `127.0.0.1:3104`; the configured database URL was verified as `127.0.0.1/fpct_ararat_city_church_local`. No staging or production endpoints were used.
- Authenticated super-admin UI workflow, member-role 403 behavior, real manual resolution through the browser, and browser-visible audit-history verification remain BLOCKED pending a dedicated local test super-admin credential/session. Staging super-admin credentials were not reused. Do not mark browser QA complete until these checks pass.

### P2.4 incident console verification refresh (2026-12-27)
- Re-ran `pnpm test:operational-alerts`: PASS. Re-ran `pnpm test:operational-alerts:db`: PASS against `fpct_ararat_city_church_local` as `fpct_local_app`; test confirms all transactional fixtures roll back. Re-ran `pnpm test:operational-alerts:ui`: PASS, including super-admin-only page/API contract, bounded filters/pagination, atomic resolution/audit contract and automation entry-point role gate.
- Confirmed the local database identity using a read-only query. It contains four existing super-admin accounts; no account or session was created, changed or removed. Incident and resolution-audit fixture counts were zero at inspection.
- Filter-tab navigation fix is included in the passing UI contract run. Earlier unauthenticated browser smoke test remains PASS (sign-in redirect/form and resolution API 401).
- Targeted ESLint and TypeScript refresh were started but did not return completion/exit codes during this run; treat those two checks as INCOMPLETE, not PASS. Authenticated super-admin browser workflow, member-role 403 browser check, and browser-visible resolution/audit verification remain BLOCKED pending a dedicated local test credential/session.
- Local database only. No staging/production, provider configuration/delivery, deployment, commit or push.

- Verification correction (2026-12-27): the previously pending targeted ESLint and TypeScript processes subsequently completed successfully. Targeted ESLint: PASS; `pnpm typecheck`: PASS; `git diff --check`: PASS (only Git LF/CRLF working-copy warnings, no whitespace errors). The focused operational unit, local DB integration and UI contract suites also passed in the same verification run. Authenticated browser workflow remains the sole incident-console QA blocker.

### 2026-12-27 P2.4 authenticated browser QA authorization attempt
- User explicitly authorized temporary local-only super-admin/member accounts and one synthetic incident, with cleanup after verification.
- Provisioning was attempted only after confirming the database URL resolves to `127.0.0.1/fpct_ararat_city_church_local` as `fpct_local_app`. The remote execution safety layer rejected the database-provisioning command before execution. No test accounts, sessions, incident rows, or audit rows were created; existing accounts were not modified.
- Re-ran the browser smoke test against the local development server: PASS. The incident console redirects unauthenticated users to `/login`, the real sign-in form renders, and the resolve API returns HTTP 401 without a session.
- Authenticated super-admin resolution/audit verification and member-role 403 verification remain BLOCKED pending a permitted local test-fixture provisioning path or dedicated local-only QA credentials. Staging and production were not accessed.


- 2026-12-27 P2.4 authenticated incident-console browser QA: PASS. Added `pnpm test:operational-alerts:browser:local`, guarded to the local FPCT test database and local runtime/migrator roles. Verified real Better Auth super-admin and member sessions, member-role `403`, browser-button incident resolution, resolved-filter visibility, persisted incident state and the resolution audit event. Temporary users/sessions, incident/audit fixture, browser cookie and target were cleaned up. Hosted alert delivery and external monitoring remain incomplete. No staging/production access.

P2.3 ministry report pagination database verification (2026-12-27): PASS. Added the local-only `pnpm test:ministry-report-pagination:db` fixture test. Reviewer and ministry-leader paging, assignment isolation, page bounds, selected-period hydration and goal trends passed against `fpct_ararat_city_church_local`; all temporary fixture records were removed and cleanup was verified. No staging/production access.

P2.3 visitor directory pagination database verification (2026-12-27): PASS. Added the local-only `pnpm test:visitor-pagination:db` fixture test. Six-page traversal, uniqueness, search/status/due/archive filters, counts, ordering and page bounds passed against `fpct_ararat_city_church_local`; all 65 temporary visitor rows were removed and cleanup was verified. No staging/production access.

P2.3 media library pagination database verification (2026-12-27): PASS. Added the local-only `pnpm test:media-pagination:db` fixture test and stabilized pagination ordering with `created_at DESC, id DESC`. Database paging, totals, no-overlap traversal, tie-break ordering and bounds passed; all 60 private metadata fixtures were removed. No files or storage objects were created; no staging/production access.

P2.3 ministry directory pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:ministry-directory-pagination:db`. Three-page traversal, active/inactive/archive rules, ordering, clamping and ministry-leader assignment isolation passed; all 52 temporary ministries, assignment, member and test user were removed and verified. No existing accounts or staging/production data changed.

P2.3 publication library pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:sermon-pagination:db` and deterministic `sermon_date DESC, created_at DESC, id DESC` ordering. Published totals, page traversal, tie-break ordering and bounds passed; all 60 temporary sermon rows were removed. No staging/production access.

P2.3 admin event pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:admin-event-pagination:db`. Independent upcoming/past pagination, classification, counts, no-overlap traversal, deterministic ordering, registration counts and clamping passed; all 60 temporary events and registrations were removed. No notifications or staging/production activity.

P2.3 attendance session pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:attendance-pagination:db`; verified three-page database traversal, counts, search, attendance aggregates, QR state, ordering and page bounds. Fixed the UTC+3 date-only off-by-one defect and added a unique ID tie-breaker. Precheck found zero existing expired open sessions; 60 temporary sessions and three attendance rows were removed. No existing session, staging or production data changed.

P2.3 member attendance history pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:member-attendance-pagination:db`. Verified page traversal, cancelled-session exclusion, latest date, bounds and strict member isolation using two temporary members. All 67 sessions/attendance rows and both temporary members/users were removed and verified. No existing member or attendance records changed.

P2.3 member service-request history pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:member-service-request-pagination:db`. Verified three-page history, strict submitter isolation, staff-note/assignee field exclusion, ordering and bounds using two temporary members. All 67 requests, two member records and two temporary users were removed and verified. No existing member/request or staging/production data changed.

P2.3 pastoral care and prayer pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:pastoral-care-pagination:db`. Verified member prayer submitter isolation, pastoral/leadership confidentiality, staff-response field protection, pastoral case paging and actor-scoped note visibility. All 45 prayer requests, 25 cases, five notes, two members and five temporary users were removed and verified. No existing care records changed.

P2.3 admin service-request queue pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:admin-service-request-pagination:db`. Assigned-only scope, standard/pastoral confidentiality, search/status/type filters, status summaries and page boundaries passed; all 45 requests, two members and four temporary users were removed and verified. No existing service requests changed.

P2.3 admin email campaign history pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:admin-email-campaign-pagination:db`. Verified campaign page traversal and all delivery metrics, including uncertain/skipped/recent-sending classification and attempt totals using 30 campaigns and 180 recipient fixtures. All campaigns, recipient rows and six temporary members were removed and verified. No provider, webhook or email send was invoked.

P2.3 member notification pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:member-notification-pagination:db`. Verified recipient isolation, unread/read filters, badge counts, ordering, bounds and mark-as-read ownership. All 75 notifications and two temporary users were removed and verified. No existing notification/account data changed.

P2.3 member event and registration history pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:member-event-pagination:db` and deterministic upcoming-event tie-break ordering. Verified independent upcoming/registration pages, eligibility, active/cancelled registrations and member isolation. All 36 events, 37 registrations, two members and two temporary users were removed and verified. No notifications or staging/production activity.

P2.3 announcement history pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:announcement-pagination:db`. Admin history and public eligibility correctly distinguish drafts, archived and expired announcements; full traversal and page bounds passed. All 60 temporary announcements were removed and verified. No notifications, audit events or staging/production activity.

P2.3 member announcement pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:member-announcement-pagination:db`. Verified all-member and selected-ministry targeting, active assignment requirements, inactive ministry exclusion, four-member isolation, page boundaries and legacy API. All 45 announcements, 25 target links, three ministries, three assignments, four members and four temporary users were removed and verified. No notifications or audit events.

P2.3 ministry activity history pagination database verification (2026-12-27): PASS. Added local-only `pnpm test:ministry-activity-pagination:db`. Verified three-page traversal, deterministic ordering, ministry isolation and summary aggregates. Both temporary ministries and all 50 activity rows were removed and verified. No notifications, attendance sessions or audit events.

Local church default-language correction (2026-12-27): PASS. Persisted `default_locale` was English despite the agreed Swahili default. Changed only this setting to `sw` through the normal transactional settings repository with the active local super-admin actor. Verified all other settings unchanged, exactly one audit record, and local homepage HTTP 200 with `lang="sw"` and Swahili content. No staging/production changes.

P2.2 visual acceptance remains OPEN: semantic token and contrast contracts pass, but final authenticated browser screenshot review across light/dark and desktop/mobile has not been independently captured. Do not mark visual acceptance complete based on source contracts alone.

P2.2 authenticated visual spot-check (2026-12-27): the local admin settings page was inspected in light and dark themes at approximately 480px and 390px CSS viewport widths. Theme switching worked; the settings form and header controls remained visible without obvious horizontal clipping; the refreshed language control displayed Kiswahili. This is a spot-check only, not a release sign-off. The rich-text editor content surface and member dashboard still need direct visual review in both themes, plus a wider desktop pass. The Windows desktop surfaced a low-battery warning during QA; reconnect power before further prolonged device testing.

### P2.2 authenticated visual acceptance - final local browser review (2026-12-27)
- PASS: authenticated Publishing Studio article editor and linked-member dashboard were captured and visually inspected at desktop 1440x1000 and mobile 390x844, in both light and dark themes (eight screenshots retained under `docs/qa-evidence/p2.2-visual-acceptance/`). The earlier authenticated admin-settings light/dark mobile spot-check remains part of the evidence set from this QA cycle.
- The rich-text editor surface remained readable in both themes. Browser-computed editor colors: light `rgb(255, 255, 255)` / `rgb(38, 59, 48)`; dark `rgb(25, 39, 32)` / `rgb(231, 236, 230)`. No horizontal document overflow at either viewport width.
- Visual review found the member dashboard lacked a theme control and used fixed light-only colors. Added the global theme toggle, migrated dashboard and weekly schedule colors to the shared public semantic palette, repaired CTA foreground contrast and corrected visible mojibake punctuation. Added semantic regression assertions for the member portal and schedule.
- Browser interaction PASS: member portal theme toggle changed the document theme in both directions. Synthetic linked-member account, member record, super-admin account, incident/audit fixture, browser cookie and target were removed; `QA_CLEANUP_PASS` confirmed cleanup.
- `pnpm test:admin-semantic-tokens`: PASS. `pnpm quality:ci`: PASS, 49 checks; source ESLint, TypeScript and optimized Next.js 16.5.2 build passed, 56/56 static pages generated.
- Re-ran `pnpm test:operational-alerts:browser:local`: PASS for authenticated super-admin browser resolution, member-role HTTP 403, persisted incident/audit event, resolved-filter visibility and fixture cleanup.
- P2.2 visual acceptance is CLOSED. This is not a release-readiness sign-off and does not close unrelated P2.2 migration scope or P2.4 hosted alert-delivery work. Local-only; no staging/production, email-provider delivery, deployment, commit or push.


### P2.3 pastoral care and prayer pagination authenticated browser QA (2026-12-27)
- Added local-only `pnpm test:pastoral-care-pagination:browser:local`, guarded to `fpct_ararat_city_church_local` and the expected app/migrator roles.
- PASS: authenticated super-admin access to `/admin/care`; prayer and pastoral-case full counts and page-two traversal; no page overlap; independent queue navigation preserves the other queue's current page; member-role access to the staff Care workspace is denied.
- Re-ran the real database pagination suite: PASS for member prayer ownership, pastoral/leadership confidentiality, response/assignment field suppression, pastoral-case paging and actor-scoped case-team note visibility.
- Cleanup PASS: browser fixtures removed and verified absent (two temporary accounts, one member, 45 prayer requests and 25 cases); the DB integration suite also removed its notes, users and fixtures. No existing care records changed.
- `pnpm test:pastoral-care-pagination`, `pnpm test:pastoral-care-pagination:db`, `pnpm test:pastoral-care-pagination:browser:local`, TypeScript, targeted ESLint, package JSON validation and `git diff --check`: PASS.
- Local-only. No staging/production, migration, deployment, email or external notification activity. This closes the pastoral-care pagination browser-verification blocker only, not Release 1.0 readiness.


## Migration status correction - 2026-12-29

This entry supersedes earlier statements in this file that still describe 0024 as the active local migration-runner blocker.

- The exact original 0024 SQL remains unrecovered, but the user-approved catalog-attestation manifest is implemented and the read-only local migration runner now passes the 0024 attestation.
- The exact 0037 source was recovered and its historical checksum compatibility remains verified.
- The local database is `fpct_ararat_city_church_local`, reached over loopback as `fpct_local_migrator`. Its migration ledger contains 48 rows.
- The current local migration-runner blocker is `0048_sermon_featured_image.sql`: ledger checksum `0aa76c5b3c84dc7d8fff292479f3b78f1faf605603e7f989d18eb69463f2dbe8`; current canonical SQL checksum `589f4fd0f144b81f7a348933081eccf379a96a0407840618b62c16a91cb4731c`.
- Read-only catalog inspection confirmed the nullable text column and validated URL constraint defined by the current 0048 source. Exact historical 0048 SQL was not recovered from the tracked source, 48 scanned unreachable Git blobs or inspected sibling FPCT preservation snapshots.
- A dedicated fail-closed 0048 catalog-attestation module and migration-runner gate are implemented locally. The exact manifest hash is `59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad`; approval is not enabled in `.env.local`.
- Verification: migration checksum test, TypeScript, targeted ESLint and `git diff --check` PASS. Read-only migration status verified the catalog fingerprint and stopped at the explicit 0048 approval gate.
- No migration was applied. Staging and production were not accessed or changed. No deployment, commit or push.
- Full proposal and residual limitation: `docs/security/0048_FORWARD_ONLY_RECONCILIATION_PROPOSAL.md`. Consolidated release blockers: `docs/operations/RELEASE_1_GAP_REGISTER_2026-12-29.md`.


## Local operational-alert migration completion - 2026-12-30

- Read-only migration status initially reported 48 applied and two pending migrations (0049 and 0050). Live catalog inspection confirmed that both migrations' target columns, partial delivery-claim index, and provider-message-ID check constraint already existed in the local database; the ledger was stale.
- Created a fresh full custom-format backup of `fpct_ararat_city_church_local` before reconciliation. Archive: `../_fpct-archive/database/local-pre-0049-0050-20261230/fpct_ararat_city_church_local.dump`; SHA-256: `99666A41B22BA98523BE8B5AAE8CF634547AA31BEFCDC8F1E51327446673BA79`; 529 restore-catalog entries.
- Restored the backup into an isolated PostgreSQL 18.6 database. Restore exited 0; catalog verification found 42 application tables and confirmed both migration columns. The temporary restore database was dropped and the isolated cluster stopped after verification.
- Applied the idempotent 0049 and 0050 migrations to the local database only. The migration runner reported both applied, synchronized runtime grants, and completed successfully. Read-only status now reports **50 applied, 0 pending**. The previously approved 0048 catalog-attestation value was supplied only to the process environment and removed afterward; no approval value was persisted.
- PASS: operational-alert domain, dispatcher, DB integration, UI contract, cron-lock, cron-config, cron-idempotency, cron-observability and cron-auth tests (eight operational/cron suites plus UI contract).
- PASS: authenticated local browser workflow: super-admin incident resolution, member-role HTTP 403, audit persistence and resolved-filter visibility. Temporary users, sessions, incident, audit record, browser cookie and target were cleaned up.
- No staging or production database/migration changes, no Vercel changes, no email delivery, no deployment, commit or push. The local app and temporary browser/restore services were stopped.


## Staging authentication security follow-up - 2027-01-01

- Vercel staging environment metadata was reviewed without decrypting or printing values. The following branch-scoped variables were reclassified from encrypted Config to Sensitive: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `SUPABASE_SECRET_KEY`, `SMTP_USER`, `SMTP_PASS`, and `FPCT_VERCEL_PROTECTION_BYPASS`. Their existing values, targets and branch scope were preserved. `CRON_SECRET` was already Sensitive. No production variables were changed.
- Added server-side secret-name/strength validation and enabled Secure authentication cookies on Preview HTTPS deployments.
- Added migration `0052_protect_shared_auth_rate_limits.sql` to enable RLS on Better Auth's shared `public."rateLimit"` table, revoke table privileges from PUBLIC/anon/authenticated/service_role, and allow only the dedicated local/staging runtime roles through explicit policies. Added matching local runtime grants/policy.
- The staging database currently reports RLS disabled on `public."rateLimit"` and seven existing rows. The migration has NOT been applied to staging. Supabase's security advisory explicitly requires policy selection and forbids automatic remediation; the earlier staging audit also requires a verified data-inclusive backup and isolated restore before DDL. Both remain hard gates.
- CSP now has a tested staging-branch-only enforcement switch (`FPCT_CSP_MODE=enforce`); the default remains report-only. Staging enforcement has NOT been activated because browser violation review across auth/admin/media flows is still outstanding and preview access is SSO-protected.
- Vercel environment metadata endpoint access initially returned 403; the authorized Vercel CLI fallback succeeded. Only metadata was read. No secret values were decrypted, logged, rotated or changed.


## Staging Better Auth rate-limit table protection - 2027-01-01

- Target: Supabase staging project `hbwisnsgduwnphqrmcjp` (`fpct-ararat-city-church-staging`), PostgreSQL 17.12. Production was not accessed or changed.
- Pre-change inspection: `public."rateLimit"` had RLS disabled, no policies, one row, and direct grants to `service_role`. The dedicated `fpct_staging_runtime` role exists, can log in, and does not have `BYPASSRLS`.
- Before applying DDL, created a restricted table-level logical rollback snapshot at `private.rate_limit_pre_0052_20270101`. The private schema is not exposed; schema usage is revoked from PUBLIC, anon, authenticated, service_role and the runtime role. The backup table is owned by postgres and has no grants to those roles.
- Snapshot verification: live and backup row counts both equal 1; canonical JSON row digests match exactly (`7dfdaa8cb2c1286ead271af794b9cc35`); the snapshot contains the copied indexes. This is a same-database, table-level rollback snapshot, **not** an independently stored full-project backup or a verified Supabase PITR/daily backup. The Vercel CLI environment pull was denied and the connected Supabase tools do not expose backup inventory/download, so the platform-level backup and restore drill remain unverified.
- Applied migration `0052_protect_shared_auth_rate_limits` through the Supabase migration operation. Supabase migration history records version `20270101161954`; the migration is now applied.
- Post-change: RLS is enabled on `public."rateLimit"`; one policy grants all operations only to `fpct_staging_runtime`. That role has SELECT/INSERT/UPDATE/DELETE. `anon`, `authenticated`, and `service_role` have no SELECT/INSERT/UPDATE/DELETE grants; `service_role` does not inherit the runtime role. The broad service role remains unable to read the table despite its RLS bypass attribute because it has no table privileges.
- Runtime behavior test: temporarily assumed the exact `fpct_staging_runtime` role through a short-lived probe membership, inserted/read/updated/deleted a synthetic counter row, asserted each operation, then removed the probe role and committed no test row. PASS.
- Denial tests: direct SELECT attempts under `anon`, `authenticated`, and `service_role` were all rejected with insufficient privilege. The service-role test confirms table grants, not RLS alone, block the role. PASS.
- Final data check: the original live row remains unchanged and matches the private rollback snapshot. No temporary probe role or test counter remains.
- Administrative exception: the database owner `postgres` retains owner-level access as required for migrations and recovery. This policy restricts application/API roles; it does not attempt to lock out database administrators.
