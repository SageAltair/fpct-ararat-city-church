# FPCT Ararat City Church â€” Release 1.0 implementation task plan

**Planning basis:** *FPCT Ararat City Church platform audit*, 2026-12-24 (15 pages).
**Scope:** one FPCT Ararat City Church installation; local and staging implementation only. Production remains explicitly out of scope until a separate release approval.
**Rule:** audit findings are planning inputs, not proof of current branch behaviour. Re-check each finding against the current code and staging before changing it. Preserve working functionality; hide/defer unused modules rather than deleting their code.

## Delivery rules

1. Work in small, independently reviewable tasks. Finish one task before starting a dependent task.
2. Prefer low-risk, reversible fixes first. Do not begin long integration tests while prerequisites such as a reachable staging deployment, migration parity, or backup access are unresolved.
3. Add focused regression checks with each change. Run the full coordinated browser/staging acceptance suite only after the implementation batch is stable.
4. Use synthetic staging fixtures only. Record cleanup and verify zero test residue.
5. No production deployment, production migration, production credentials, or production data access is authorized by this plan.
6. Keep the current single-church modular monolith. Do not introduce multi-tenancy or rewrite the application.
7. Treat sensitive religious, pastoral, prayer, visitor and member data as high-confidentiality data. Do not expose it in logs, analytics, exports, or broad admin roles.
8. Track each item as **NOT STARTED / IN PROGRESS / PASS / FAIL / BLOCKED / DEFERRED** with evidence and date. A code implementation is not a workflow PASS.

## Current work carried forward

- **Task 03 - Media deletion and member audit consistency:** implementation commit fa5116f and audit-plan documentation commit cc106fd are pushed on staging/task-03-media-audit. Rights withdrawal commit 140b083 and framework patch commit 05cc877 are also pushed. Latest Vercel preview deployment dpl_4svKzLVmaFTBfZ1Qqa8SDt3NVh4u for commit 05cc877 is READY and its build log confirms Next.js 16.5.2. The preview is SSO-protected: unauthenticated HTTP 200 responses are Vercel Login HTML, not the FPCT application. Browser/API smoke tests and staging integration remain BLOCKED until authenticated preview access and staging DB/storage prerequisites are available. Local media deletion and member-audit policy tests PASS. Production untouched.
- **Email/cron hardening:** isolated and pushed as commit 85eb8af on staging/email-cron-hardening. Local typecheck, lint, focused email/webhook/cron/waitlist tests and production build PASS. Its Vercel preview build is BLOCKED because that branch has no branch-scoped DATABASE_URL or BETTER_AUTH_SECRET; the existing 18 staging variables are scoped to the Task 03 branch. Resend API/webhook credentials are not configured. No migrations were applied. Production untouched.
- **Staging database:** the operational notes record a 2026-12-23 schema reconciliation and a restorable application-scope backup with isolated restore validation. The audit report says staging is out of step. Reconfirm the live ledger, deployed commit and backup freshness before any further DDL. Do not assume either note supersedes live evidence.

## P0 â€” release safety and legal blockers

### P0.1 Remove unlicensed public publications

**Status - IN PROGRESS (2026-12-24):** the audited John MacArthur PDF is withdrawn and 10 remaining static files are quarantined outside the repository with SHA-256 preservation checks. The public static catalogue is empty. A read-only local database audit found one public media record, the church logo, and no private records; staging inventory remains uninspected. New public uploads and visibility changes now require rights attestation recorded in the append-only audit log. The quarantined items still need evidence review and the logo's ownership should be confirmed. P0.1 is not complete.
- Inventory every downloadable/publication file, catalogue entry, thumbnail and public link.
- Immediately unpublish/remove the John MacArthur title identified by the audit unless written permission is produced. Check every other book for documented rights.
- Preserve only materials authored by the church, public-domain works, or works with recorded permission.
- **Done when:** every public library item has a rights record; unlicensed items are no longer publicly retrievable; links and catalogue are consistent.

### P0.2 Establish one valid server deployment path
- Confirm the Vercel server deployment for the current reviewed branch builds, serves dynamic routes and uses staging-only services.
- Verify health route, auth page, database connectivity, storage and protected-route behaviour on the preview.
- Only after that path is proven, remove the GitHub Pages workflow that builds/uploads `./out`, and remove stale Pages-specific configuration/documentation. Do not leave the project without a working deployment path.
- Correct the workflow's pnpm version mismatch if any remaining workflow uses a version other than the package manager pinned in `package.json` (currently 12.10.0).
- **Done when:** one documented Vercel server deployment path is green; no static Pages workflow remains; a fresh branch deployment is reproducible.

### P0.3 Patch framework security version

**Status - PASS (2026-12-24):** the official Next.js December 2026 security release identifies 16.5.2 as the patched Active LTS release for 16.5. Both next and eslint-config-next are upgraded from 16.5.1 to 16.5.2, with the lockfile updated. Local typecheck, source lint, media-deletion/member-audit tests and production build PASS. Vercel preview deployment dpl_4svKzLVmaFTBfZ1Qqa8SDt3NVh4u is READY and build logs confirm Next.js 16.5.2. Runtime application smoke remains separately BLOCKED by Vercel SSO.
- Verify the advisory and supported patch release for the installed Next.js 16.5.1 and matching eslint-config-next.
- Upgrade Next.js and matching framework tooling together to a verified patched version; update lockfile.
- **Done when:** typecheck, source lint, focused tests and production build pass; deployed preview reports the expected version.

### P0.4 Database hardening and migration parity

**Status - BLOCKED (2026-12-24):** local read-only migration status now ignores Windows CRLF/LF differences, but two genuine historical checksum mismatches remain in migrations 0024 and 0037. The related database objects exist; exact applied SQL has not been recovered. Task 09 also found UPDATE granted to three append-only history tables through broad default privileges; migration 0041 and grant synchronization now revoke it, verified in an isolated local schema. Neither 0040 nor 0041 has been applied to the normal local database. Do not change the ledger or run pending migrations until 0024/0037 are reconciled. Staging still requires the complete backup/restore gate.
- Re-read the current staging migration ledger and live schema with authorized read-only access; compare against every numbered migration and staging-only hardening record.
- Separate local-only role migrations from staging-specific RLS/grants. Keep `fpct_staging_runtime`; never copy local role names blindly.
- Reconfirm RLS, policies and least-privilege grants for all current tables, including newly added email/cron tables.
- Prepare a reviewed, idempotent, staging-specific reconciliation only for verified drift.
- **Hard gate:** no staging DDL until a fresh, complete, data-inclusive staging backup/PITR point is confirmed and a restore into an isolated database is verified. A schema-only or RLS-truncated dump is not sufficient.
- **Done when:** ledger and live schema reconcile, policies/grants are verified, backup restore drill is recorded, and a fresh staging-only release check passes. Production is not part of this task.

## P1 â€” required for Release 1.0

### P1.1 Public language routing and encoding

**Status - IN PROGRESS (2026-12-24):** Task 04 now provides stable `/sw` and `/en` routes for the public navigation pages, locale-aware public links and language switching, first-party locale persistence, and locale-prefixed login/register/password-setup entry points. Existing unprefixed URLs remain available. Local route smoke checks, rendered-language checks, targeted ESLint, TypeScript, Next.js production build and encoding scan PASS. Remaining: complete language-copy alignment, human Swahili review and staging verification.
- Introduce one shared locale source and stable public routes: `/sw` as default and `/en` for English.
- Preserve locale through navigation, reload, sign-in entry and internal links; do not mix Swahili and English in one content block.
- Re-save affected files as UTF-8 and remove all mojibake such as `Ã‚Â©` and `Ã‚Â·`.
- Keep the complete Swahili and English versions aligned.
- **Done when:** locale survives navigation and reload on every public route; automated scan finds no known mojibake; human Swahili review is signed off.

### P1.2 Public responsive/accessibility baseline

**Status - IN PROGRESS (2026-12-24):** local Task 05 adds a public skip link/main-content target, keyboard-operable locale-aware navigation (Escape closes and restores focus), 44px+ controls, stronger visible focus, responsive nav collapse at 1100px, tablet/mobile grid reflow, text wrapping, readable public body copy, reduced-motion support and selected light/dark WCAG AA contrast checks. TypeScript, production build, changed-file ESLint and source-level responsive/locale/encoding tests PASS. Browser viewport checks cover the required sizes plus a 640px CSS viewport as a 200%-zoom-equivalent reflow check. Remaining: complete browser result, exhaustive contrast review, real 200% browser zoom and assistive-technology/manual review.
- Fix the verified 768px tablet overflow across all public pages; collapse navigation below 1100px.
- Enforce body text 17â€“18px where practical and never below 14px; secondary text must remain legible.
- Make controls at least 44px; add skip link, keyboard-operable menu, visible focus, semantic landmarks and 200% zoom support.
- Meet WCAG 2.2 AA contrast and interaction expectations.
- **Done when:** no horizontal overflow at 320, 375, 430, 768, 1024, 1280 and desktop widths; keyboard, zoom and contrast checks pass.

### P1.3 Public website purpose and visitor journey

**Status - IN PROGRESS (2026-12-24):** Task 06 adds localized Visit and Contact pages, makes Visit the homepage primary action, displays configured schedule/address only (with explicit missing-data fallback), generates directions only from a configured address, and adds shared footer links. Local route/build/type/lint/contract checks PASS. Public forms and Privacy page are intentionally deferred until P1.4 provides approved privacy/consent policy and shared abuse protection; the existing visitor/prayer APIs are authenticated and must not be exposed anonymously. No service time or street address was invented.
- Make the first job of the site helping a visitor attend a gathering.
- Add verified Sunday gathering time, address and directions to the homepage. Resolve missing service times with church leadership; never invent fallback times.
- Add a short visitor/contact/prayer request form with a named responder, explicit consent, safe validation, abuse protection and audit trail. Keep WhatsApp available.
- Add Visit, Contact and Privacy pages; unify the public header/footer across announcements, events and sign-in entry points.
- Use approved, captioned church photography with consent, with extra safeguards for children. Do not place text over faces.
- **Done when:** a visitor can understand when/where to gather, submit a contact request, receive a safe confirmation and be followed up by an authorized person.

### P1.4 Privacy, consent and security controls

**Status - IN PROGRESS (2026-12-24):** Task 07 moves Better Auth authentication counters to shared PostgreSQL storage in production code and adds migration 0040 plus runtime DML grants. Task 08 adds global baseline security headers and production-only HSTS. CSP remains deferred pending a complete external-origin and inline-script inventory. An isolated local PostgreSQL integration test passed across two independent Better Auth instances. The normal local migration ledger is BLOCKED by two unresolved historical checksum mismatches (0024 and 0037), so migration 0040 has not been applied. Task 15 now adds shared PostgreSQL abuse counters and bounded request bodies to registration eligibility, event registration, waitlist join and offer confirmation. Migration 0042 remains unapplied because local migration history is blocked by checksum mismatches 0024/0037; no staging or production changes.
- Publish a reviewed privacy notice explaining purposes, access, retention, contact and data-subject rights. Obtain local legal review for Tanzania data protection requirements, sensitive religious/pastoral data and any registration obligations.
- Define retention periods for member, visitor, pastoral, prayer, audit and analytics data; implement only after policy approval.
- Add security headers: content security policy, frame protection, transport security and appropriate content/referrer policies; test compatibility.
- Shared PostgreSQL rate limits now cover Better Auth sign-in/sign-up plus public eligibility, event registration, waitlist join and offer confirmation. Public contact/prayer submission endpoints remain intentionally absent; staff MFA, CSP, approved privacy/retention policy, bot-protection decision and staging verification remain.
- Add staff two-factor authentication for administrators, finance officers and pastors. Select email or authenticator after threat/recovery review; define recovery procedure.
- Audit unused library admin endpoints (delete, set-password, impersonation); disable unneeded routes or require explicit permission and audit records.
- **Done when:** abuse tests demonstrate throttling, staff MFA is enforced, security headers are verified on staging, consent/retention policy is documented, and sensitive-data access is least-privilege.

### P1.5 Role scope and separation of duties
**Status - IN PROGRESS (2026-12-24):** Task 16 removes church-wide event write/roster permissions and generic attendance access from ministry leaders until event records can be scoped by ministry. Ministry leaders retain activity-based attendance only when they have an active leader/assistant assignment to that ministry. Pastoral case access is now restricted to pastor/super-admin. Migration 0043 adds database-level payer/submitter/approver separation with a preflight guard; isolated tests pass. Staging role checks and finance staffing approval remain outstanding.
- Add a reviewed `ministry_id` relationship to church events before restoring ministry-leader event editing or roster exports.
- Review prayer-request confidentiality separately; it is not the same permission as pastoral cases.
- Confirm at least three distinct authorized people can perform submitter, approver and payer steps. Obtain a written treasurer/leadership backup or delegation decision if staffing is insufficient. Do not weaken the three-person rule silently.
- Add role-based regression coverage for every revised rule.
- **Done when:** staging tests prove unauthorized cross-ministry and pastoral reads/edits/exports are denied, own-ministry attendance remains usable, and one expense completes end-to-end under the approved three-person policy.

### P1.6 Invitations and member account lifecycle
- Configure a publicly reachable HTTPS custom domain for staging; Vercel preview aliases protected by SSO are not valid password-setup destinations.
- Configure canonical auth URL and trusted origins for that domain.
- Re-run invitation email receipt, set-password, first sign-in, email verification, password reset and role assignment using a synthetic account.
- **Done when:** a recipient redeems a real staging invitation and signs in with the intended role; links never point to localhost or an SSO-blocked preview alias.

### P1.7 Event registration abuse protection
- Shared per-event source limits and cross-IP contact/token limits plus bounded request bodies are implemented locally in Task 15; migration 0042 is pending and no staging verification has occurred.
- Retain duplicate/capacity enforcement and protect roster access/export; add bot protection only after a provider and privacy impact are approved.
- Ministry leaders are temporarily read-only for church-wide events because `church_events` has no ministry key; do not restore write/roster access until a reviewed ministry relationship and scoped API/UI exist.
- Verify waitlist email, cancellation and promotion notifications.
- **Done when:** automated abuse attempts are rejected, permitted registration works, and role tests prove scope.

### P1.8 Finance, reports and communications
**Status - IN PROGRESS (2026-12-24):** Local cron authentication, schedule mapping, idempotency, transaction-scoped concurrency locks and automation-run observability now pass. Hosted secrets, staging grants, actual scheduled runs, finance role sessions and email delivery remain blocked on staging/Vercel access.
- Verify giving reversal for finance officers under the approved compensating-entry model; preserve immutable financial history.
- Verify expense submit/approve/pay and period close with real staging role sessions.
- Verify report totals against source records, exports and month-close snapshots.
- Complete Resend/SMTP campaign delivery, webhook signature validation, event tracking, retry, idempotency, unsubscribe/preferences and failure reporting. Keep campaigns hidden/deferred until delivery and consent are proven.
- Verify all four scheduled jobs with correct bearer secret, schedule, timezone, concurrency lock and observable outcomes. Do not trigger bulk notifications during QA.
- **Done when:** each journey has recipient-approved delivery or database evidence, correct audit records, retry/idempotency evidence and clean fixture cleanup.

## P2 â€” usability, performance and operational quality

### P2.1 Dashboard navigation and task-first home
- Replace totals-first landing with role-specific tasks due today: follow-ups, approvals, attendance and drafts.
- Use the proposed activity navigation: **Today Â· People Â· Gatherings Â· Care Â· Publish Â· Money Â· Reports Â· Settings**.
- Merge pastoral care, prayer and requests into Care; merge analytics into Reports; move Automations under Settings; merge content and communication into Publish.
- Hide deferred modules rather than deleting working code. Keep finance visible only to trained/authorized roles. Remove website statistics from roles that do not manage the website.
- Dashboard role starts: Pastor â†’ Care/follow-ups; Secretary â†’ Visitors/attendance; Ministry leader â†’ own ministry; Finance officer â†’ approvals/month close; Media editor â†’ drafts; Member â†’ next gathering/notices.
- **Done when:** staff can complete common daily tasks unaided in short usability sessions; each role sees only its own work.

### P2.2 Design system and readable interface
- Replace decorative orbits, grain, side labels, numbering and excessive ornaments with a calm, consistent church identity.
- Adopt audit token direction as a proposal: Ink `#17201B`, White `#FFFFFF`, Mist `#F3F5F2`, Church green `#1C6B38`, FPCT yellow `#FFD400` reserved for the This Sunday block, Slate `#4F5A53`.
- Typography proposal: Literata for headings/scripture and Source Sans 3 for interface/body; body 17â€“18px; minimum 14px.
- Use one token-based stylesheet, remove duplicate/forced overrides gradually, one primary action per screen, and cards only for comparable items.
- Keep public, sign-in, member and admin brand consistent. Motion only in response to user action.
- **Done when:** WCAG 2.2 AA checks pass and all key screens have consistent type, spacing, contrast and interaction patterns.

### P2.3 Data scale and page states
- Add server-side pagination, search and useful filters to members, visitors, giving, expenses and other capped/unpaged lists.
- Ensure records beyond former caps (for example 250 visitors or 300 finance rows) remain reachable.
- On phones, render tables as labelled rows with search and three useful filters.
- Standardize loading, empty, success, failure and not-found/error states. Add custom not-found and error pages.
- **Done when:** deep-page records are reachable; phone workflows are usable; each state has a clear recovery path.

### P2.4 Monitoring and unified quality gate
- Add application error monitoring and alerts for failed scheduled jobs, email/webhook failures, database connectivity and storage errors without leaking personal data.
- Create one maintained test command and CI gate. Add browser tests for core visitor, member, attendance, finance and publishing journeys.
- A failing required test must block deployment.
- **Done when:** CI runs typecheck, lint, focused unit/integration tests and browser smoke tests; deliberate failing test blocks preview promotion; alerts are demonstrated safely.

## P3 â€” later, owner-dependent improvements

- Gradually align modules with the documented domain/application/infrastructure/presentation layering when those modules are next changed. Do not rewrite the whole system.
- Format compressed source files as they are touched; do not run a risky mass reformat during release work.
- Enable discipleship paths and other deferred modules only when a named leader agrees to own and use them.
- Reconsider additional campaigns/engagement features only after delivery, consent and operational ownership are proven.

## Cross-cutting acceptance matrix

| Area | Minimum evidence before Release 1.0 |
|---|---|
| Public visitor journey | Swahili/English route persistence, verified schedule/location, mobile/keyboard/zoom checks, contact/prayer request received and followed up |
| Auth and roles | Invitation redemption, staff MFA, session and role checks, denial tests for cross-ministry and confidential pastoral data |
| People and care | Member lifecycle, visitor consent/follow-up/conversion, pastoral privacy |
| Gatherings | Event creation, abuse-resistant registration, waitlist, attendance and QR check-in |
| Money | Giving/reversal, expense three-person control, receipt access, period close and report reconciliation |
| Publish and communications | Rights-cleared library, content lifecycle, campaign consent/delivery/webhook/retry/unsubscribe |
| Operations | Migration parity, least privilege, complete backup and isolated restore, cron outcomes, monitoring/alerts |
| Deployment | Reproducible server build, preview smoke test, documented rollback, no Pages/static export path |

## Immediate next execution sequence

1. Task 03 preview deployment is READY, but Vercel SSO intercepts unauthenticated requests with its own Login HTML. Obtain an approved staging access path and run real app/API/database/storage checks; the local staging integration test is also blocked by the missing .env.staging.local file.
2. Email/cron/webhook work is isolated and pushed on staging/email-cron-hardening; resolve branch-scoped staging variables and missing Resend credentials before end-to-end deployment verification.
3. Continue P0.1 by auditing staging's database-backed media inventory once authenticated staging access and backup prerequisites are available, and collect rights evidence for the 10 quarantined files. Do not remove the Pages workflow until dynamic routes, database connectivity and staging services are proven on Vercel.
4. Execute P0.3 framework patch.
5. Reconfirm staging migration ledger, current deployment commit and recoverable backup; only then plan any staging DDL (P0.4).
6. Finish P1.1 with human Swahili review and staging verification; then implement P1.2 responsive/accessibility fixes in small local-first slices.
7. Implement P1.3 visitor journey and P1.4 privacy/security foundations.
8. Resolve policy decisions and implement P1.5/P1.6/P1.7.
9. Finish P1.8 finance, reports, email and cron end-to-end workflows.
10. Deliver P2 dashboard/design/data/monitoring work in small batches.
11. Run one coordinated staging browser acceptance week across all critical church workflows, collect staff feedback, clean fixtures and issue a Release 1.0 decision.
12. Keep P3 deferred until after Release 1.0 unless a new risk makes an item mandatory.

**Release decision:** no launch approval until every P0 and P1 item is PASS, the cross-cutting acceptance matrix is evidenced, and church leadership approves public content and policy decisions.


## Evidence added 2026-12-24 - Task 04 public encoding slice

- Created isolated branch `staging/task-04-public-encoding` from the verified Task 03 branch.
- Corrected UTF-8 mojibake in `src/app/components/PublicSiteChrome.tsx`: brand separator and footer copyright/tagline. Existing WhatsApp separators were already valid and were left unchanged.
- Added `pnpm run test:public-encoding` to prevent recurrence of the known `C2 B7`, `C2 A9` double-encoded sequences and the Unicode replacement character in public chrome.
- Local verification: `test:public-encoding` PASS; TypeScript PASS; source ESLint PASS; Next.js 16.5.2 production build PASS; `git diff --check` PASS.
- No staging credentials, remote services, database, storage, or production resources were used or changed.
- This is a narrow encoding subtask only. `/sw` and `/en` stable routes, locale persistence across reload/navigation, whole-public-surface scan and human language review remain NOT STARTED. P1.1 is not complete.


## Evidence added 2026-12-24 - Task 04 locale routing

- Stable locale route aliases now serve `/sw`, `/en`, and their public navigation pages (`about`, `ministries`, `church-life`, `resources`). Existing unprefixed routes remain functional.
- Locale-aware links and the EN/SW switch preserve the current public page. Locale preference is saved in a first-party cookie and localStorage for legacy unprefixed pages. Login, registration and password-setup entry routes also support locale prefixes and preserve locale across their internal links.
- Local production-server smoke test on port 3102: HTTP 200 for `/sw`, `/en`, all five public pages in both languages, `/sw/login`, `/en/login`, `/sw/register`, `/en/register`, `/sw/reset-password` and `/en/reset-password/test-token`. Server-rendered checks confirmed Swahili/English copy and localized navigation/auth links.
- `pnpm run test:public-locale`: PASS. `pnpm run test:public-encoding`: PASS. Targeted ESLint on changed files: PASS. TypeScript: PASS. Next.js 16.5.2 production build: PASS. `git diff --check`: PASS.
- No staging or production resources were accessed or modified. P1.1 remains IN PROGRESS pending full content alignment, human Swahili review and staging verification.


## Evidence added 2026-12-24 - Task 05 responsive/accessibility baseline

- Navigation is collapsed at widths <=1100px with an accessible menu toggle; Escape closes and restores focus. Added bilingual skip link and main-content focus target. Public language controls have a labelled group; menu links are 48px high and toggle/language/theme controls are >=44px.
- Tablet and mobile layouts now reflow at 760px and 540px; long Swahili headings can wrap rather than forcing page overflow. Public body copy is >=15px where practical. Focus indicators and reduced-motion support are explicit.
- Source contract test checks key interaction/semantic hooks and selected WCAG AA contrast pairs in both light and dark theme.
- Browser acceptance uses real Chromium/Edge via DevTools Protocol across public routes and viewport widths 320, 375, 430, 640, 768, 1024, 1100, 1101 and 1280; 640 CSS px approximates a 1280px viewport at 200% zoom for reflow purposes.
- `pnpm run lint:source` reports six existing Next.js anchor-navigation lint errors in unrelated admin pages. Targeted ESLint on changed files passes; unrelated admin code is left untouched.
- P1.2 is not complete until browser acceptance, exhaustive contrast, actual browser zoom and assistive-technology review are signed off. Staging and production remain untouched.


### Task 05 browser verification result

- `pnpm run test:public-responsive:browser`: PASS, 70/70 route/viewport checks across the five public routes in light and dark themes. Tested widths: 320, 375, 430, 640, 768, 1024, 1100, 1101 and 1280 CSS px. No horizontal overflow. 640 CSS px is the reflow-equivalent of a 1280 CSS px desktop viewport at 200% zoom, not a substitute for manual browser zoom testing.
- Keyboard behavior: menu opens, Escape closes it and returns focus to the toggle. Menu button 48x48, nav links 48px high, language controls 44x44. Skip link becomes visible on focus. At 1100px the menu toggle is shown; at 1101px desktop navigation is shown. PASS.
- Local browser only. Staging and production remain untouched. P1.2 remains IN PROGRESS pending actual browser zoom, full WCAG contrast audit and assistive-technology review.


## Evidence added 2026-12-24 - Task 06 visitor journey

- Isolated branch `staging/task-06-visitor-journey` created from the Task 05 baseline. Homepage primary CTA now opens Visit; secondary CTA opens Contact. Added localized `/sw/visit`, `/en/visit`, `/sw/contact`, `/en/contact` and retained unprefixed `/visit` and `/contact`.
- Visit page displays church-configured gathering schedule and address; missing values produce explicit contact-before-travel guidance. Maps directions are shown only when a street address is configured. Contact page displays configured responder/contact channels. Footer includes Visit and Contact links.
- Public anonymous contact/prayer forms are not implemented: existing APIs require authenticated permissions and no shared anonymous rate limiter/bot protection and approved consent/retention workflow has been verified. Do not bypass this boundary. Privacy page is deferred until P1.4 policy approval.
- `pnpm run test:public-visitor`, `test:public-locale`, `test:public-encoding`, `test:public-responsive`, TypeScript, changed-file ESLint, Next.js 16.5.2 production build and `git diff --check`: PASS. Built production-server smoke: HTTP 200 on all six unprefixed/localized Visit/Contact routes with expected language/content markers.
- Staging, database, storage, Vercel and production untouched. P1.3 remains IN PROGRESS; verified schedule/address, public safe form and follow-up, Privacy page, approved consent-cleared photography and complete visitor follow-up workflow remain.


## Evidence added 2026-12-24 - Task 07 shared authentication rate limits

- Better Auth 1.7.30 is configured for database-backed rate-limit storage in production, while local development remains memory-backed until migration 0040 is applied. The existing 10 requests / 60 seconds global rule is retained. Migration 0040 creates public.rateLimit and an index on lastRequest; local runtime grants include DML access only.
- `pnpm run test:auth-rate-limit`: PASS. Test provisions a temporary schema on local PostgreSQL, applies the migration, and verifies the actual project auth instance plus a second independent auth instance share a counter. A separate client IP remains independent. Temporary schema is removed in cleanup.
- `pnpm run test:migration-checksum`: PASS. Migration SQL hashes are now canonicalized to LF and BOM-free form, so Git Windows CRLF checkout no longer causes false mismatches.
- Read-only local migration status is still BLOCKED by two genuine checksum mismatches in applied migrations 0024 and 0037. The corresponding database objects exist, but historical SQL has not been recovered. Do not edit the ledger or run migrations until these two are reconciled. Migration 0040 remains pending and was not applied to the normal local database.
- No staging, storage, Vercel or production changes. Public API/event/waitlist rate limits, bot protection, staff MFA, security headers, policy-approved privacy notice and staging verification remain.


## Evidence added 2026-12-24 - Task 08 baseline security headers

- Next.js now sends nosniff, frame denial, strict-origin-when-cross-origin referrer policy, camera/microphone/geolocation restrictions and no cross-domain policy on all routes. HSTS is added only for `VERCEL_ENV=production` and does not include subdomains/preload.
- `pnpm run test:security-headers`: PASS for local, preview and production policy selection. Local HTTP smoke PASS across homepage, Visit, Contact, protected admin redirect, health API and Better Auth session endpoint; all responses include baseline headers and local HTTP omits HSTS.
- CSP intentionally deferred until scripts, image/media/font sources, auth callbacks, storage and integrations are inventoried. No unreviewed CSP shipped. Actual Vercel production header verification remains pending.
- TypeScript, targeted ESLint, Next.js 16.5.2 production build and `git diff --check`: PASS. Staging, Vercel and production untouched.


## Evidence added 2026-12-24 - Task 09 append-only grants and local migration drift

- Local read-only migration ledger: 39 applied rows; LF-normalized checksum verification removes 36 false Windows line-ending mismatches. Two real mismatches remain (0024 and 0037). The corresponding finance-period and engagement-analytics schema objects are present, but the original applied SQL has not been recovered. Migration execution remains blocked.
- Added migration 0041 to revoke UPDATE from append-only visitor follow-up history, confidential pastoral case notes and anonymous engagement events. Runtime grant synchronization and database/grant-runtime.sql repeat these revokes after broad default privileges.
- `pnpm run test:append-only-grants`: PASS against an isolated schema and the actual local runtime role. SELECT/INSERT still work; UPDATE is rejected for all three tables. TypeScript, targeted ESLint and diff checks PASS.
- Migration 0040/0041 not applied to normal local database; staging and production untouched. Recover original 0024/0037 SQL and verify exact schema parity before migration execution.

## Evidence added 2026-12-24 - Task 10 public resource rights quarantine

- Created isolated branch `staging/task-10-resource-rights-quarantine` from the clean Task 09 branch.
- Cross-checked all 10 remaining static public resource files against `src/modules/content/presentation/resource-catalog.ts` and `public/Resources/`.
- Because no item had documented authorship, public-domain status or written online-distribution permission, all 10 were copied to the local quarantine directory outside the repository (`C:\Dev\Builder\02-Projects\client\fpct-ararat-city-church-resource-quarantine-20261224`). SHA-256 hashes were verified byte-for-byte before the public copies were removed. No original bytes were deleted.
- Removed the 10 entries from the public catalogue and left it intentionally empty pending rights approval. The public `public/Resources/` directory now contains no files. No history rewrite was performed; older Git commits may still contain prior versions.
- Added `pnpm run test:public-resource-rights`, which checks that all 10 filenames are absent from the public directory and catalogue and remain recorded as quarantined in the rights register.
- The separate database-backed `PublicMediaLibrary` remains a distinct publication path and is not certified by this static-file task; its published records and storage URLs require a separate rights audit.
- No staging, Vercel, database, storage service or production resources were accessed or modified.
- P0.1 static publication inventory: **PASS for removal from current public tree**. Overall P0.1 remains **IN PROGRESS** until each item has documented rights approval and the database-backed media library is audited.


## Evidence added 2026-12-24 - Task 11 local public media audit and rights gate

- Created isolated branch `staging/task-11-public-media-rights-audit` from Task 10.
- Read-only local database audit: `app.media_assets` contains 1 row (1 public, 0 private). The sole public record is the official FPCT church logo at `/assets/brand/fpct-logo.jpg`; the referenced local file exists. This is a church identity asset, not a publication. Its formal ownership approval should be confirmed by church leadership. Staging was not queried.
- Found that the admin media upload form and visibility API previously allowed public publishing without rights evidence.
- Added server-side validation for church-authored, public-domain and written-permission bases; rights holder/author; evidence reference; distribution scope that explicitly covers public online distribution; written-permission date when applicable; and an explicit publisher confirmation.
- Public upload records and private-to-public visibility changes now write a `media.rights_attested` audit event in the same database transaction as the media change. The repository and application layer also reject public publishing without an attestation object. Private uploads and public-to-private changes remain available without public-rights evidence.
- Updated the bilingual publishing studio forms to collect the evidence before a public upload or visibility change.
- `pnpm run test:media-rights-policy`: PASS for accepted bases and rejection of missing, incomplete, future-dated and unsupported attestations. `pnpm run test:media-storage`: PASS. `pnpm run test:media-delete`: PASS with cleanup. Targeted ESLint and TypeScript: PASS.
- The attestation is an auditable staff declaration, not automatic legal verification. Staff must inspect the referenced evidence; existing staging media records still require a separate inventory review.
- No migrations, staging, Vercel, Supabase storage or production resources were changed.
- P0.1 remains IN PROGRESS pending rights evidence review, leadership confirmation of the logo rights holder, and staging media inventory audit.


## Evidence added 2026-12-24 - Task 12 workflow package-manager alignment

- Created isolated branch `staging/task-12-workflow-pnpm-alignment` from Task 11.
- Confirmed `package.json` pins pnpm 12.10.0 while the only GitHub Actions workflow used pnpm 12.9.1.
- Updated `.github/workflows/deploy.yml` to pnpm 12.10.0. The GitHub Pages workflow is intentionally retained because a verified replacement Vercel deployment path is not yet available.
- Added `pnpm run test:workflow-toolchain` to compare the workflow's pnpm version against the package-manager pin and prevent future drift.
- Local workflow consistency test, targeted ESLint and `git diff --check`: PASS. No application build was required for this workflow-only change.
- No workflow was manually dispatched; no GitHub Pages or Vercel deployment was triggered. No staging or production resources were changed.
- P0.2 remains IN PROGRESS until a reproducible Vercel server deployment and authenticated application smoke test are proven; only then may the static Pages workflow be removed.

## Evidence added 2026-12-24 - Task 13 public tablet responsiveness verification

- Created isolated branch `staging/task-13-tablet-responsive` from Task 12.
- The audit report had measured public pages at 843 px wide on a 768 px viewport. The current local branch no longer reproduces that issue: the browser acceptance test completed 70 viewport checks across Home, About, Ministries, Church Life and Resources in light/dark themes at 320, 375, 430, 640, 768, 1024, 1100, 1101 and 1280 px (applicable subsets per theme). Result: 70 checks, 0 failures.
- Verified responsive menu open/close at 1100 px, desktop navigation at 1101 px, Escape-key close and focus return, 44 px menu/language targets, and visible skip link.
- Improved the browser test to report the widest overflowing elements on failure and block `/api/engagement` requests during visual testing. The local `app.web_engagement_events` count remained 349 after the run, confirming no test analytics were written.
- No CSS change was necessary for the previously reported public tablet overflow; it is already resolved in the current code. This does not certify admin tables/forms, 200% zoom, real-device behaviour or all keyboard flows. P1.2 remains IN PROGRESS for those remaining surfaces.
- Local-only test. No staging, Vercel, Supabase or production resources were changed.


## Evidence added 2026-12-24 - Task 14 public analytics consent

- Created isolated branch `staging/task-14-analytics-consent` from Task 13.
- Added a bilingual Swahili/English public analytics choice panel. First-time visitors receive no analytics identifier and no analytics events until explicit acceptance. Decline is equally visible and does not restrict site access.
- Added a persistent footer privacy-choice control. Reopening choices changes consent to pending, immediately removes the browser analytics identifier and pauses tracking. Users can accept or decline again.
- Consent cookie uses Path=/, SameSite=Lax, one-year expiry and Secure on HTTPS.
- Enforced consent server-side on POST /api/engagement. Missing, declined and pending consent return 204 without recording; accepted requests proceed through normal event validation and handling.
- Automated policy test: PASS. API test: PASS (anonymous/declined/pending ignored; accepted reaches validation). Headless Chrome test: PASS for first visit, decline, reopening, accept, identifier creation after acceptance and withdrawal/identifier removal. Analytics POSTs were intercepted during browser tests to prevent test writes.
- Targeted ESLint, TypeScript and full production build: PASS. No schema migration required.
- Local only. No staging, Vercel, Supabase or production resources changed.
- Scope note: this is a consent gate for first-party website analytics, not a complete privacy-policy, data-subject request or retention-compliance implementation. Existing records are not deleted by withdrawing consent.


## Evidence added 2026-12-24 - Task 15 public registration abuse controls (local implementation)

- Audit confirmed Better Auth sign-up already uses the shared PostgreSQL rate-limit store in production (10 requests / 60 seconds). Anonymous event registration and event waitlist join/offer-confirmation routes did not have equivalent shared abuse controls. Public contact/prayer submission APIs remain intentionally absent; authenticated visitor/prayer APIs were not exposed.
- Added migration 0042 for shared public API counters. Counter identifiers are HMAC-SHA256 digests; raw IP addresses, email addresses and phone numbers are not persisted. The migration grants runtime DML only when the local/staging runtime roles exist.
- Event registration and waitlist now enforce per-event IP limits (5 / 60 seconds) and cross-IP per-contact limits (3 / hour). Waitlist offer confirmation has a cross-IP per-token limit (5 / hour) plus the per-event IP limit. All checks fail closed if trusted client IP metadata or the database limiter is unavailable. HTTP 429 includes Retry-After; no contact data is included in rate-limit responses.
- The migration has not been applied to the normal local database because migration reconciliation remains blocked by historical checksum mismatches 0024 and 0037. No staging or production changes. Isolated PostgreSQL integration, route-level abuse tests, and full build/lint verification remain pending.


## Evidence added 2026-12-24 - Task 15 public registration abuse audit

- Completed a local source audit and recorded route-by-route controls and gaps in `docs/security/PUBLIC_REGISTRATION_ABUSE_AUDIT.md`.
- The next implementation slice is deliberately local-first: define/test the limiter contract, then implement and integration-test atomic shared PostgreSQL buckets in an isolated schema. Only after these checks pass should the anonymous eligibility, event registration, waitlist join and waitlist confirmation handlers be wired to it.
- Do not apply migrations to the normal local database while checksums 0024/0037 remain unresolved. Do not run staging DDL without a fresh complete backup and verified isolated restore. Production remains out of scope.
- Audit result: **PASS (inventory complete)**. Runtime abuse protection: **NOT STARTED**.


## Evidence added 2026-12-24 - Task 15 public registration abuse implementation

- Better Auth public sign-up retains its active-member database hook and 10 requests / 60 seconds shared rate limit. Eligibility preflight now adds 5 requests / minute per trusted source and 3 / hour per email across sources, with a 2 KiB streamed JSON ceiling.
- Anonymous event registration adds 5 / minute per source/event and 3 / hour per contact/event across sources. Waitlist join adds 5 / minute per source/event and 3 / hour per email/event across sources. Waitlist offer confirmation adds 5 / minute per source/event and 5 / hour per token/event across sources. Event action JSON bodies are capped at 4 KiB.
- Production source identity trusts only Vercel's edge-generated `x-vercel-forwarded-for`; spoofed `x-forwarded-for` and `x-real-ip` are ignored. Missing source identity fails closed in production. Local development uses a shared loopback bucket. Counters are HMAC-SHA256 digests; no raw IP/contact/token values are stored. HTTP 429 responses include Retry-After; database failure fails closed with 503.
- Migration 0042 creates the shared counter table and grants runtime DML to the known local/staging runtime roles when present. Daily analytics-retention cron now also deletes expired public API counters. Neither migration 0042 nor any other migration was applied to the normal local database.
- `pnpm run test:public-api-rate-limit`: PASS in an isolated PostgreSQL schema, including 20 concurrent requests (5 allowed, 15 blocked), event/source separation, cross-IP contact limit, window reset, Retry-After, spoofed/missing IP rejection in production, database failure behavior and HMAC-only persistence. Isolated schema cleaned up.
- `pnpm run test:public-api-body-limit`: PASS for valid, declared-size, streamed-size, malformed and empty bodies. `pnpm run test:public-api-abuse-policy`: PASS. `pnpm run test:auth-rate-limit`: PASS across two independent Better Auth instances. `pnpm run test:event-waitlist`: PASS for FIFO promotion and 24-hour offer expiry. TypeScript, changed-file ESLint, Next.js production build and `git diff --check`: PASS.
- Staging and production remain untouched. Staging verification is BLOCKED pending migration reconciliation, full backup/restore gate and approved staging access. P1.4/P1.7 remain IN PROGRESS.


## Task 15 follow-up verification - 2026-12-24

- Added RLS to migration 0042 and idempotent policies scoped to the local/staging runtime roles. Integration tests now rerun the migration in a temporary schema and assert RLS is active and each existing runtime role has its own policy.
- Qualified the daily retention delete against public.public_api_rate_limits; the retention cron removes counters after their 48-hour expiry.
- Eligibility email throttling uses a cross-IP HMAC bucket, preventing source-IP rotation from bypassing the per-email ceiling.
- PASS: PostgreSQL concurrency and migration-idempotency/RLS integration, bounded JSON tests, abuse-policy test, TypeScript, targeted ESLint, production build (102 routes), and git diff --check. Temporary schema cleanup passed.
- Migration history remains BLOCKED. Read-only status still reports checksum mismatch 0024; 0037 is also mismatched. No matching historical SQL was found in local backup folders, Git history, or 44 unreachable Git blobs. The migration ledger was not modified and migration 0042 remains unapplied.
- Route-level HTTP/E2E and staging verification remain pending. No staging or production resources were changed.

- Final Task 15 regression additions: route-order assertions prove IP/contact/token checks execute before request parsing or registration/waitlist/confirmation side effects; retention-helper unit test verifies only expired public counters are deleted and affected-row counts are reported. Both tests PASS.


## Evidence added 2026-12-24 - Task 16 role scope and separation

- Source audit found that ministry leaders had global church-event registration/export and generic attendance permissions despite no `ministry_id` on `church_events` and no ministry check in generic attendance routes. Containment now removes those global permissions; ministry activity attendance remains available only through active assigned-ministry scope.
- `church_admin` no longer has `pastoral_care` permissions and is no longer an assignable pastoral case worker. Only `pastor` and `super_admin` can read/manage confidential pastoral cases. Prayer-request permissions remain separate and require their own policy review.
- Existing expense code already enforces submitter != approver and payer != submitter/approver. Migration 0043 adds database checks for payer separation and refuses migration if conflicting historical rows exist. It has not been applied to the normal local database.
- `pnpm run test:authorization`: PASS (role matrix and scoped route assertions). `pnpm run test:expense-separation`: PASS on isolated PostgreSQL schemas, including valid three-person flow, both prohibited actor collisions, and migration preflight refusal.
- Staging role verification, ministry-to-event schema design and three-person staffing confirmation remain open. Task 16 TypeScript, targeted ESLint, Next.js production build and diff checks PASS. No staging or production changes. See `docs/security/ROLE_SCOPE_AND_SEPARATION_AUDIT.md`.


## Evidence added 2026-12-24 - Task 17 cron and scheduled-job safety

- `vercel.json` defines four Vercel Schedules with explicit GET request methods: monthly reports, visitor follow-ups, analytics retention and hourly waitlist. Schedule expressions are UTC; local Dar es Salaam run times are 08:00, 08:00, 08:15 and hourly respectively. Vercel Schedules are currently Beta and default to POST/UTC unless configured; all four paths explicitly use GET.
- All four routes now acquire independent transaction-scoped PostgreSQL advisory locks after bearer authentication. Concurrent same-job invocations return 409 with Retry-After; lock/database setup errors fail closed with 503. Failed transaction cleanup destroys the pooled connection.
- Automation run start/completion logging is mandatory. Migration 0044 and the staging runtime grant script provide the required automation_runs privileges; neither has been applied.
- Local tests: cron auth, config mapping, independent-connection lock contention/release, run-history failure propagation and job idempotency all PASS. No cron endpoint was invoked and no email/reminder was sent.
- Staging CRON_SECRET, staging DB grants, hosted schedule history and recipient isolation remain BLOCKED. Do not deploy/activate these schedules until Vercel confirms the Preview/Production target. No staging or production changes. See `docs/security/CRON_SAFETY_AUDIT.md`.


## Task 17 follow-up verification - 2026-12-24

- Lock tests now cover the wrapper lifecycle, 409 overlap response, Retry-After, lock release after success/failure, auto-release on lost database session, fail-closed pool outage, cross-role lock visibility and discarding a connection after uncertain transaction cleanup.
- Automation observability test now verifies the actual local runtime role can insert and complete `app.automation_runs` inside a transaction, then rolls the transaction back and confirms no test row remains.
- Implementation uses transaction-scoped advisory locks on a dedicated PostgreSQL client, held in an explicit transaction for the job duration. This supports transaction poolers; job duration and the one-connection-per-running-job pool cost must be monitored.
- Cron auth/config/lock/observability/idempotency tests, TypeScript, targeted ESLint and production build PASS. No cron endpoint or scheduled job was invoked. Migration 0044 remains unapplied; staging and production remain untouched.
