# FPCT Ararat City Church: implementation status

Last source inventory: 2026-12-24
Branch inspected: staging/task-17-cron-safety-audit

## How to read this register

This is a source-code inventory, not a declaration that every workflow is production-ready. **Implemented** means there is a corresponding route/module/UI or database capability in the repository. **Verification outstanding** means the complete user journey has not been re-proven against the current deployed application in this inventory. A feature is not release-ready merely because its files exist or its static tests pass.

## Current repository baseline

- Next.js App Router application with Better Auth and PostgreSQL (`pg`).
- 44 numbered application SQL migration files in `database/migrations/` and four historical staging-only SQL records in `database/staging-migrations/`.
- Server-side Supabase Storage adapter with separate public-media and private-document buckets. The staging bucket integration was previously verified; see `STAGING_RECONCILIATION.md` for the dated evidence and its scope.
- English and Kiswahili support is implemented across public, admin and member-facing areas. Complete route-by-route translation verification must be treated separately from the existence of translation helpers.
- Local and staging configuration files are separate and ignored by Git. Production remains outside this implementation activity.
- Current work branch: staging/task-17-cron-safety-audit (Task 17 scheduled-job auth, concurrency and observability hardening; local/isolated tests only, migration 0044 not applied to the normal local database, no staging or production resources touched).

## Feature inventory

| Area | Repository evidence | Status | Remaining release evidence / work |
|---|---|---|---|
| Public website | Home, about, church-life, announcements, events, ministries, resources, visit and contact routes | Partially implemented | Visit/contact pages and homepage attendance CTA are implemented; verified gathering time/address must be supplied in church settings. Public contact/prayer forms, privacy page and complete visitor follow-up journey remain outstanding. |
| Authentication | Better Auth routes, login, registration, reset-password pages, member claim/password/session APIs | Implemented | Better Auth counters and public registration/event/waitlist abuse counters use shared PostgreSQL storage in code; migrations 0040 and 0042 remain unapplied because local migration history has two unresolved checksum mismatches. Local isolated-schema abuse tests pass; staging verification remains blocked. Hosted invitation QA remains blocked until a public HTTPS custom domain is attached and verified. |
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

- The connected Vercel project reports a READY latest deployment, but it is not marked live and has no production target. Its only assigned domains are Vercel preview aliases; SSO protection is enabled for all deployments except custom domains. No custom domain is attached, so password setup and verification links cannot yet be made publicly reachable. The deployed commit remains unverified. This inventory did not deploy anything.
- Staging migration reconciliation remains blocked by confirmed schema drift: the last inspected Supabase management ledger contained application migrations 0001–0020, 0028, 0033 and 0034, plus four staging-specific records, but omitted 0022–0027 and 0029–0032. Local migrations 0035–0039 have since been added and are not evidenced as applied to staging. Live inspection previously confirmed missing objects and two stale constraints. A staging-specific reconciliation, recoverable backup and deployed-commit check are required before any DDL.
- Complete authenticated browser workflows must be verified against that current staging build, rather than inferred from old route smoke tests or source assertions.
- Actual email delivery, cron execution, finance receipt upload/download, event waitlist notifications and report delivery need current staging evidence.
- Database backup and restore need a recent, documented restore drill. The connected Supabase tools cannot list/download backups; inspect the staging project at Dashboard -> Database -> Backups. A schema-only snapshot is not a data backup, and a backup file existing is not equivalent to a successful restore.
- Public website needs a final visual/responsive/accessibility/SEO pass.
- Production environment configuration, domain, deployment permissions, production database and storage readiness must be reviewed only after staging is approved. No production changes are authorized by this register.

## Execution order

1. Assign and verify a publicly reachable staging custom domain for invitations, confirm staging deployment/configuration access, and keep production untouched.
2. Reconcile staging migration ledger against the current repository and verify the deployed commit.
3. Run one coordinated authenticated staging workflow covering member lifecycle, visitor conversion, attendance, ministries, events/waitlist, care, finance, content, communication and reports. Reuse one session and synthetic fixtures; clean them up.
4. Fix confirmed workflow failures, not speculative edge cases. Keep targeted checks close to each fix.
5. Complete infrastructure restore/delivery checks and public website review.
6. Produce a final release decision with explicit PASS / FAIL / BLOCKED / INCOMPLETE evidence.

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
- P1.2 remains IN PROGRESS pending full color/contrast audit, actual browser 200% zoom and assistive-technology review. No staging, database, storage, Vercel or production resources were changed.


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
