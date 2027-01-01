# FPCT Ararat City Church Ã¢â‚¬â€ Release 1.0 implementation task plan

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

## P0 Ã¢â‚¬â€ release safety and legal blockers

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

**Status - BLOCKED (2026-12-24):** exact applied SQL for migration 0037 has now been recovered from a local release-safety snapshot and SHA-256 verified against its ledger row; the source is preserved under `docs/security/recovered-migrations/`. Migration 0024 remains the sole known historical source blocker: eight independent backups corroborate its ledger checksum and applied timestamp, but no exact SQL copy has been found. The read-only migration runner still stops at 0024. Task 09 also found UPDATE granted to three append-only history tables through broad default privileges; migration 0041 and grant synchronization now revoke it in an isolated local schema. Neither 0040 nor 0041 has been applied to the normal local database. Do not change the ledger or run pending migrations until 0024 is recovered or a separately reviewed forward-only reconciliation is approved. Staging still requires the complete backup/restore gate.
- Re-read the current staging migration ledger and live schema with authorized read-only access; compare against every numbered migration and staging-only hardening record.
- Separate local-only role migrations from staging-specific RLS/grants. Keep `fpct_staging_runtime`; never copy local role names blindly.
- Reconfirm RLS, policies and least-privilege grants for all current tables, including newly added email/cron tables.
- Prepare a reviewed, idempotent, staging-specific reconciliation only for verified drift.
- **Hard gate:** no staging DDL until a fresh, complete, data-inclusive staging backup/PITR point is confirmed and a restore into an isolated database is verified. A schema-only or RLS-truncated dump is not sufficient.
- **Done when:** ledger and live schema reconcile, policies/grants are verified, backup restore drill is recorded, and a fresh staging-only release check passes. Production is not part of this task.

## P1 Ã¢â‚¬â€ required for Release 1.0

### P1.1 Public language routing and encoding

**Status - IN PROGRESS (2026-12-24):** Task 04 now provides stable `/sw` and `/en` routes for the public navigation pages, locale-aware public links and language switching, first-party locale persistence, and locale-prefixed login/register/password-setup entry points. Existing unprefixed URLs remain available. Local route smoke checks, rendered-language checks, targeted ESLint, TypeScript, Next.js production build and encoding scan PASS. Remaining: complete language-copy alignment, human Swahili review and staging verification.
- Introduce one shared locale source and stable public routes: `/sw` as default and `/en` for English.
- Preserve locale through navigation, reload, sign-in entry and internal links; do not mix Swahili and English in one content block.
- Re-save affected files as UTF-8 and remove all mojibake such as `Ãƒâ€šÃ‚Â©` and `Ãƒâ€šÃ‚Â·`.
- Keep the complete Swahili and English versions aligned.
- **Done when:** locale survives navigation and reload on every public route; automated scan finds no known mojibake; human Swahili review is signed off.

### P1.2 Public responsive/accessibility baseline

**Status - IN PROGRESS (2026-12-24):** local Task 05 adds a public skip link/main-content target, keyboard-operable locale-aware navigation (Escape closes and restores focus), 44px+ controls, stronger visible focus, responsive nav collapse at 1100px, tablet/mobile grid reflow, text wrapping, readable public body copy, reduced-motion support and selected light/dark WCAG AA contrast checks. TypeScript, production build, changed-file ESLint and source-level responsive/locale/encoding tests PASS. Browser viewport checks cover the required sizes plus a 640px CSS viewport as a 200%-zoom-equivalent reflow check. Remaining: exhaustive contrast review, full manual keyboard/screen-reader and assistive-technology review, human Swahili review and staging verification.
- Fix the verified 768px tablet overflow across all public pages; collapse navigation below 1100px.
- Enforce body text 17Ã¢â‚¬â€œ18px where practical and never below 14px; secondary text must remain legible.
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

**Status - IN PROGRESS (2026-12-24):** Task 07 moves Better Auth authentication counters to shared PostgreSQL storage and adds migration 0040 plus runtime grants. Task 08 adds baseline security headers and production-only HSTS; CSP remains deferred pending origin/script inventory. Task 15 adds shared PostgreSQL abuse counters and bounded request bodies. Migrations 0040 and 0042 remain unapplied because the local migration runner is blocked at 0024. The exact applied 0037 source is now recovered and archived; 0024 remains unresolved. No staging or production changes.
- Publish a reviewed privacy notice explaining purposes, access, retention, contact and data-subject rights. Obtain local legal review for Tanzania data protection requirements, sensitive religious/pastoral data and any registration obligations.
- Define retention periods for member, visitor, pastoral, prayer, audit and analytics data; implement only after policy approval.
- Add security headers: content security policy, frame protection, transport security and appropriate content/referrer policies; test compatibility.
- Shared PostgreSQL rate limits now cover Better Auth sign-in/sign-up plus public eligibility, event registration, waitlist join and offer confirmation. Public contact/prayer submission endpoints remain intentionally absent. Local auth admin-surface hardening, data-retention inventory and security-header/CSP feasibility audits are complete. Staff MFA feasibility is confirmed with the installed Better Auth 1.7.30 TOTP plugin, but MFA remains deferred pending schema migration, role-aware enforcement and tested recovery design. A source inventory of all 104 API route handlers is complete; all 10 static-heuristic exceptions were manually classified, and local public API rate-limit integration tests pass. Migration 0024 still blocks safe migration execution. Approved privacy/retention policy, CSP nonce implementation, bot-protection decision and staging verification remain.
- Add staff two-factor authentication for administrators, finance officers and pastors. Select email or authenticator after threat/recovery review; define recovery procedure.
- **Complete:** audited Better Auth generic admin endpoints and disabled unused delete, set-password, impersonation, generic role/update and cross-user session operations; retained only invitation provisioning. See `docs/security/AUTH_ADMIN_ENDPOINT_AUDIT.md`.
- **Done when:** abuse tests demonstrate throttling, staff MFA is enforced, security headers are verified on staging, consent/retention policy is documented, and sensitive-data access is least-privilege.

### P1.5 Role scope and separation of duties
**Status - IN PROGRESS (2026-12-24):** Task 16 removes church-wide event write/roster permissions and generic attendance access from ministry leaders until event records can be scoped by ministry. Ministry leaders retain activity-based attendance only when they have an active leader/assistant assignment to that ministry. Pastoral case access is now restricted to pastor/super-admin. Migration 0043 adds database-level payer/submitter/approver separation with a preflight guard; isolated tests pass. Staging role checks and finance staffing approval remain outstanding.
- Add a reviewed `ministry_id` relationship to church events before restoring ministry-leader event editing or roster exports.
- **Complete locally:** prayer-request confidentiality is now separate from pastoral cases; church admins see leadership-scoped requests only, pastors/super-admins retain authorized care access, and secretary/ministry-leader/member self-access is limited to own submissions. Bounded request bodies and private/no-store responses are enforced. See `docs/security/PRAYER_REQUEST_CONFIDENTIALITY_AUDIT.md`. Leadership policy approval and staging role checks remain.
- Confirm at least three distinct authorized people can perform submitter, approver and payer steps. Obtain a written treasurer/leadership backup or delegation decision if staffing is insufficient. Do not weaken the three-person rule silently.
- Add role-based regression coverage for every revised rule.
- **Done when:** staging tests prove unauthorized cross-ministry and pastoral reads/edits/exports are denied, own-ministry attendance remains usable, and one expense completes end-to-end under the approved three-person policy.

### P1.6 Invitations and member account lifecycle
**Status - IN PROGRESS (2026-12-25):** local source review confirms invitation links use the canonical HTTPS custom origin, the invite route serializes member/email association, refuses elevated-role or conflicting accounts, leaves email unverified until password setup, and records preparation/send/failure audit events. Safe local checks for public URL policy, 315 authorization assertions, shared auth rate limits and member audit policy PASS. The dedicated invitation workflow script is staging-mutating and sends a real password-setup email; it was deliberately not run. Staging custom-domain reachability, real delivery, password setup and first sign-in remain BLOCKED pending approved staging QA.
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
**Status - IN PROGRESS (2026-12-24):** Local cron and email safety tests pass. Resend webhook signature verification, event persistence, delivery tracking, hard-bounce/complaint suppression and RFC 8058 one-click unsubscribe are implemented locally and covered by unit plus isolated PostgreSQL temporary-table integration tests. Campaign sending remains default-off. Migration 0045 is pending because the local migration runner is blocked at 0024. Hosted Resend secrets, sender-domain verification, webhook registration, staging grants, actual scheduled runs, finance role sessions and controlled delivery evidence remain outstanding.
- Verify giving reversal for finance officers under the approved compensating-entry model; preserve immutable financial history.
- Verify expense submit/approve/pay and period close with real staging role sessions.
- Verify report totals against source records, exports and month-close snapshots.
- Complete Resend/SMTP campaign delivery, webhook signature validation, event tracking, retry, idempotency, unsubscribe/preferences and failure reporting. Keep campaigns hidden/deferred until delivery and consent are proven.
- Verify all four scheduled jobs with correct bearer secret, schedule, timezone, concurrency lock and observable outcomes. Do not trigger bulk notifications during QA.
- **Done when:** each journey has recipient-approved delivery or database evidence, correct audit records, retry/idempotency evidence and clean fixture cleanup.

## P2 Ã¢â‚¬â€ usability, performance and operational quality

### P2.1 Dashboard navigation and task-first home
- Replace totals-first landing with role-specific tasks due today: follow-ups, approvals, attendance and drafts.
- Use the proposed activity navigation: **Today Ã‚Â· People Ã‚Â· Gatherings Ã‚Â· Care Ã‚Â· Publish Ã‚Â· Money Ã‚Â· Reports Ã‚Â· Settings**.
- Merge pastoral care, prayer and requests into Care; merge analytics into Reports; move Automations under Settings; merge content and communication into Publish.
- Hide deferred modules rather than deleting working code. Keep finance visible only to trained/authorized roles. Remove website statistics from roles that do not manage the website.
- Dashboard role starts: Pastor Ã¢â€ â€™ Care/follow-ups; Secretary Ã¢â€ â€™ Visitors/attendance; Ministry leader Ã¢â€ â€™ own ministry; Finance officer Ã¢â€ â€™ approvals/month close; Media editor Ã¢â€ â€™ drafts; Member Ã¢â€ â€™ next gathering/notices.
- **Done when:** staff can complete common daily tasks unaided in short usability sessions; each role sees only its own work.

### P2.2 Design system and readable interface
- Replace decorative orbits, grain, side labels, numbering and excessive ornaments with a calm, consistent church identity.
- Adopt audit token direction as a proposal: Ink `#17201B`, White `#FFFFFF`, Mist `#F3F5F2`, Church green `#1C6B38`, FPCT yellow `#FFD400` reserved for the This Sunday block, Slate `#4F5A53`.
- Typography proposal: Literata for headings/scripture and Source Sans 3 for interface/body; body 17Ã¢â‚¬â€œ18px; minimum 14px.
- Use one token-based stylesheet, remove duplicate/forced overrides gradually, one primary action per screen, and cards only for comparable items.
- Keep public, sign-in, member and admin brand consistent. Motion only in response to user action.
- **Done when:** WCAG 2.2 AA checks pass and all key screens have consistent type, spacing, contrast and interaction patterns.

### P2.3 Data scale and page states

**Status - IN PROGRESS (updated 2026-12-28):** the page-state foundation remains in place: root and locale-segment 404 boundaries return HTTP 404 with branded recovery; route/global error boundaries provide safe retry/home actions without exposing exception details; shared admin loading/error boundaries expose accessible busy/alert semantics. Server-side pagination and filter-preserving page states are now implemented and covered by source, database and authenticated-browser evidence across the principal member and admin data workflows. Responsive acceptance now includes 12 admin mobile-view source contracts, 70 public browser viewport checks in light/dark themes, and authenticated member-history/announcement checks at 320, 375, 768 and 1280 CSS pixels. Full P2.3 remains IN PROGRESS: the admin responsive browser gate now passes 32 routes at four widths (128 checks), including four existing dynamic detail routes (visitor, attendance session, ministry and event), the principal import/report/settings/content submodules, and mobile drawer open/close. Remaining work is a cross-module audit/standardization of loading, empty, success and error states.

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

## P3 Ã¢â‚¬â€ later, owner-dependent improvements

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
6. P1.1 and P1.2 local implementation is now complete for automated checks: locale routing/copy alignment, 70 browser viewport checks and 10-route accessibility DOM checks pass. Remaining gates are human Swahili review, exhaustive contrast review, full manual keyboard/screen-reader and assistive-technology review and staging verification; native 200% zoom now passes on all 10 public routes.
7. P1.3 has localized Visit/Contact routes and verified-config-only schedule/address behavior. Complete the visitor workflow only after P1.4 defines approved privacy, consent, retention and abuse-protection policy; do not expose anonymous pastoral/prayer APIs.
8. P1.4 local auth hardening has removed unused generic Better Auth impersonation, deletion, direct password-setting and cross-user session permissions. The data-retention inventory is documented. Remaining P1.4 gates are church-approved privacy/retention policy, staff MFA provider/recovery decision, security-header/CSP origin inventory and staging authorization regression; do not automate sensitive-record deletion before policy approval.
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
- P1.2 is not complete until browser acceptance, exhaustive contrast, manual assistive-technology review is signed off. Native 200% browser zoom has been verified on all 10 public routes. Staging and production remain untouched.


### Task 05 browser verification result

- `pnpm run test:public-responsive:browser`: PASS, 70/70 route/viewport checks across the five public routes in light and dark themes. Tested widths: 320, 375, 430, 640, 768, 1024, 1100, 1101 and 1280 CSS px. No horizontal overflow. 640 CSS px is the reflow-equivalent of a 1280 CSS px desktop viewport at 200% zoom, not a substitute for manual browser zoom testing.
- Keyboard behavior: menu opens, Escape closes it and returns focus to the toggle. Menu button 48x48, nav links 48px high, language controls 44x44. Skip link becomes visible on focus. At 1100px the menu toggle is shown; at 1101px desktop navigation is shown. PASS.
- Local browser only. Staging and production remain untouched. P1.2 remains IN PROGRESS pending exhaustive WCAG contrast audit and manual assistive-technology review; native 200% browser zoom now passes on all 10 public routes.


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
- No CSS change was necessary for the previously reported public tablet overflow; it is already resolved in the current code. This does not certify admin tables/forms, admin 200% zoom, real-device behaviour or all keyboard flows. P1.2 remains IN PROGRESS for those remaining surfaces.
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


## Evidence added 2026-12-24 - Task 18 email campaign safety

- Campaign delivery is default-off. Both the API and admin workspace require `EMAIL_CAMPAIGNS_ENABLED=true` plus a configured provider. Drafts remain available. Do not enable until webhook tracking and one-click unsubscribe are implemented and staging-verified.
- Campaign delivery now uses a transaction-scoped PostgreSQL advisory lock. SMTP uncertain retries require the new `email_campaigns.retry_uncertain` permission, assigned to `super_admin` only.
- Recipients are rechecked immediately before provider invocation for active membership, current explicit consent, verified linked account and unchanged email. Ineligible recipients are recorded as skipped and excluded from provider attempt/failure counts.
- SMTP 4xx/5xx rejection is distinguished from ambiguous 2xx/3xx or malformed responses. Campaign summaries distinguish sent, failed, skipped and uncertain.
- Local role, campaign-policy and email database integration tests PASS. TypeScript, targeted ESLint and production build PASS. The live email test was not run.
- Resend webhook signature/event tracking and one-click unsubscribe/List-Unsubscribe are still BLOCKED and must be completed before campaign sending is enabled. No email was sent; no staging or production resources changed. See `docs/security/EMAIL_CAMPAIGN_SAFETY_AUDIT.md`.


## Task 18 latest local implementation - 2026-12-24

- Resend webhook verification and event ingestion are implemented locally. Raw body is capped at 256 KiB; Svix signatures are verified against the exact body and a five-minute timestamp window; supported events are allowlisted and deduplicated by provider event ID.
- Recipient event timestamps and an event ledger are defined in pending migration 0045. Campaign UI now distinguishes provider accepted, delivered, delayed, bounced, complained, opened and clicked outcomes.
- One-click unsubscribe is implemented with a opaque authenticated member/email-bound token, confirmation GET, RFC 8058 POST action, audit entry and both List-Unsubscribe headers. Campaign enablement fails closed without unsubscribe configuration and, for Resend, webhook signing secret.
- Permanent hard bounces and provider suppression due to previous bounces block the affected email address. Complaints and previous-complaint suppression revoke consent and are audited. Suppression is tied to the email address, not permanently to the member record.
- PASS: webhook unit tests, unsubscribe tests, campaign retry/policy tests, 277 role assertions, TypeScript, targeted ESLint and diff check. A fresh production build is being re-run after final suppression changes.
- INCOMPLETE: no database-backed webhook persistence/replay integration test or real Resend callback has run. Migration 0045 has not been applied. Local migration status remains blocked by checksum drift at 0024 and 0037. Staging Resend secrets, sender-domain verification, webhook registration, runtime grants and real delivery remain unverified.
- Keep `EMAIL_CAMPAIGNS_ENABLED=false`. No email was sent; no migration, staging or production resource was changed.


## Task 18 database verification follow-up - 2026-12-24

- The Resend persistence transaction is now a shared function used by both the production webhook route and isolated PostgreSQL integration test.
- Added `pnpm test:resend-webhook:db`; it exercises the real persistence function on connection-local `pg_temp` tables. It verifies idempotency, recipient isolation, bounce/suppression behavior, complaint consent revocation/audit, and atomic rollback after a forced audit failure.
- The local runtime role has TEMP privilege but cannot create a database or persistent schema. `app.email_campaign_events` is absent pending migration 0045. The isolated test therefore leaves all persistent data and migration state untouched.
- PASS: isolated DB persistence test, webhook unit test, unsubscribe test, campaign policy test, email consent DB test, 277 authorization assertions, migration checksum test, TypeScript, targeted ESLint, diff check and Next.js production build (104 routes).
- Remaining gates: resolve historical checksum drift 0024/0037 before applying 0045; then verify actual `app`-schema grants, register the Resend webhook, verify sender domain and perform controlled staging delivery. Staging and production remain untouched; no email was sent.


## Migration reconciliation follow-up - 2026-12-24

- Recovered the exact originally applied `0037_engagement_analytics.sql` from the local release-safety snapshot. Its SHA-256 matches the live migration ledger byte-for-byte; the recovered file and timestamp are documented in `docs/security/MIGRATION_RECONCILIATION_0024_0037.md`.
- `0024_financial_period_controls.sql` remains the sole known historical source blocker. Its applied checksum/timestamp are corroborated by eight backups, but exact SQL has not been recovered. Remote Git refs and targeted project/user-folder filename searches found no additional copy.
- The live ledger query was read-only. No migration file, ledger row, schema, staging or production resource was changed. Migration runner remains blocked at 0024; forward-only reconciliation requires separate review before execution.


## Historical migration checksum verification - 2026-12-24

- Restored the exact applied 0037 SQL source recovered from the local release-safety snapshot. Added a narrowly scoped historical checksum verifier requiring both the known applied ledger hash and the independently verified canonical SQL hash. Changed SQL, unknown migration names and incorrect ledger hashes remain rejected; new migrations use canonical checksums.
- PASS: migration checksum regression suite (including tamper rejection), TypeScript and targeted ESLint.
- The read-only migration status check now reaches the remaining known blocker, 0024. Its original SQL is still unrecovered; its applied checksum/time are corroborated by eight backups. No migration or ledger changes were applied. Staging and production untouched.


## 0024 source recovery outcome - 2026-12-24

- Expanded search across 47 unreachable Git blobs, 2,595 project/workspace text files, VS Code history, Antigravity workspace history and local AI/editor session logs did not find the original applied 0024 SQL. Candidate temp/session artifacts were rejected because they contain only the current tracked SQL or ledger data.
- Fresh read-only local catalog audit confirms the expected 0024 table, 13 columns, constraints, functions, enabled triggers, index, RLS policy and runtime grants. This proves current postconditions only, not historical source equivalence.
- Proposal prepared at `docs/security/0024_FORWARD_ONLY_RECONCILIATION_PROPOSAL.md`. It requires explicit approval before any attestation implementation or migration execution. No 0024 allowlist, runner bypass, ledger edit or database mutation.
- 0037 is now recovered and strictly verified. 0024 remains the sole migration-chain blocker. Staging and production untouched.


## P1.1 locale follow-up - 2026-12-24

- Resolved saved/default locale propagation across unprefixed public routes. The shared public chrome now updates `document.lang` and dispatches the resolved locale; visitor/contact content subscribes to it. This prevents the header being English while the visitor page remains Swahili.
- Localized the remaining English-only hero/about/ministries labels on Swahili pages and corrected the `TAFakARI` typo. English footer tagline now follows English locale.
- PASS: public locale, visitor journey, encoding and responsive contract tests; TypeScript; targeted ESLint; production build (104 routes); diff check.
- P1.1 remains IN PROGRESS pending human Swahili review, manual browser/accessibility review and staging verification. No deployment or database changes.
- Final accessibility-copy pass localized the public home link and church-logo/community image alternative text. The final post-change Next.js production build PASSed (104 routes).


## P1.1 / P1.2 browser acceptance evidence - 2026-12-24

- P1.1: footer logo alt text now follows the selected locale; header logo, footer logo and public home link have localized accessible names. Locale contract test, targeted ESLint and TypeScript PASS.
- P1.2 browser matrix PASS: 70 viewport combinations across `/sw`, `/sw/about`, `/sw/ministries`, `/sw/church-life`, `/sw/resources`; light widths 320, 375, 430, 640, 768, 1024, 1100, 1101, 1280 and dark widths 320, 640, 768, 1024, 1280. Zero overflow/theme failures.
- Added `pnpm test:public-accessibility:browser`; 10 primary routes across both locales PASS: one H1, banner/nav/main/footer landmarks, no unnamed visible links/buttons, no images missing alt and correct `<html lang>`.
- Responsive contract test PASSes selected WCAG AA contrast token calculations, reduced-motion rules and touch-target/focus/skip-link source assertions. Browser matrix PASSes Escape close/focus restoration, 44px+ menu/language controls and skip-link visibility. Analytics event POSTs were blocked in browser tests.
- 640 CSS-pixel viewport is zoom-equivalent reflow coverage only. Native 200% browser zoom now passes on all 10 public routes; full manual keyboard-only walkthrough, screen reader/manual assistive technology, exhaustive contrast review, human Swahili review and staging remain outstanding. P1.1/P1.2 stay IN PROGRESS.
- No staging or production deployment, database change or email activity.
- Final verification after footer-alt changes and browser-test integration: TypeScript PASS; Next.js 16.5.2 production build PASS with 104 routes; targeted ESLint and `git diff --check` PASS. `package.json` remains valid UTF-8 JSON without BOM. No temporary `.fpct-*` files remain.


## P1.4 local auth admin-surface hardening - 2026-12-24

- Audited Better Auth admin plugin routes and app usage. Only `auth.api.createUser` is used for invitation provisioning. Generic impersonation, user deletion, direct password setting, email/phone setting, generic user listing/get/update/ban/role-setting and cross-user session administration were unused.
- Restricted `super_admin` and `church_admin` Better Auth plugin permissions to `user.create`; super_admin also has no generic plugin session permissions. Custom transactional role assignment, invitation audit trail and member self-session management remain in place.
- PASS: 315 authorization assertions across eight roles, TypeScript, targeted ESLint and diff check. No database migration or account/session changes.
- Detailed evidence: `docs/security/AUTH_ADMIN_ENDPOINT_AUDIT.md`. Staging auth regression and staff MFA remain outstanding; P1.4 remains IN PROGRESS.
- Final production build after the P1.4 permission hardening: PASS, Next.js 16.5.2, 104 routes. `package.json` parses as valid UTF-8 JSON; no temporary `.fpct-*` files remain. Changes remain uncommitted and unpushed.


## P1.4 data-retention inventory - 2026-12-24

- Confirmed current automated retention: anonymous engagement events 180 days; shared public API abuse counters expire after 48 hours; waitlist offers expire after 24 hours as a state transition but attendee data remains; auth sessions have a 12-hour logical lifetime (physical expired-session row cleanup not verified).
- No automatic purge found for member/visitor, prayer/pastoral, discipleship, attendance, finance, audit, campaign recipient/event, notification or media data. Archive/soft-delete/expiry is not erasure.
- Created `docs/security/DATA_RETENTION_INVENTORY.md` with the data categories, observed behavior, policy decisions and safe rollout order. No deletion automation was added pending leadership and Tanzanian legal/accounting approval.
- Read-only source/migration review; no database, staging or production changes. P1.4 remains IN PROGRESS.


## P1.4 security-header/CSP feasibility - 2026-12-24

- Confirmed current baseline headers and production-only HSTS are already applied globally and covered by `pnpm test:security-headers`.
- Source scan found no app-authored scripts, HTML injection sinks, iframe or eval; external destinations are outbound WhatsApp/Maps links, Resend is server-side, and media is local. Strict CSP is blocked by missing per-request nonce propagation and widespread inline style attributes; CSS also uses a data-URI image.
- Documented nonce, style strategy, report-only rollout and required staging test sequence in `docs/security/SECURITY_HEADERS_CSP_AUDIT.md`. No CSP or header policy was changed.
- No staging or production changes. P1.4 remains IN PROGRESS.

## P1.5 finance and authorization regression follow-up - 2026-12-25

- Re-ran `pnpm test:authorization`: PASS, 315 assertions across eight roles. `git diff --check`: PASS.
- `pnpm test:finance:periods`: PASS, seven local PostgreSQL integration checks. Closed-period cash giving/payment are blocked, compensating reversal preserves the original giving record, closed snapshots are immutable, and transaction rollback/cleanup leaves no test rows.
- Source and regression review confirms three-person expense separation: submitter cannot approve, payer differs from submitter and approver, with matching database constraints in migration 0043. This is a technical guard, not evidence that the church currently has three available authorized people.
- Migration 0043 was not applied; the migration runner remains blocked at unresolved historical migration 0024. No staging or production operations were performed. Leadership staffing approval and staging end-to-end expense verification remain BLOCKED.

## P1.2 browser accessibility and responsive re-verification - 2026-12-25

- Re-ran browser acceptance with the local dev server correctly started on port 3104. The first attempt was invalid because no server was listening; the corrected run is authoritative.
- `pnpm test:public-accessibility:browser`: PASS, 10 Swahili/English public routes, zero failures for landmarks, H1, accessible names, image alt and document language.
- `pnpm test:public-responsive:browser`: PASS, 70 viewport/theme checks, zero overflow/theme failures; Escape close and focus restoration, 44px touch targets, skip link and desktop navigation breakpoint all PASS. Analytics writes were blocked.
- 640 CSS-pixel reflow proxy passed; separate native Edge 200% zoom verification now PASSes on all 10 public routes. Manual keyboard/screen-reader review remains INCOMPLETE. No staging or production changes.

## P1.2 keyboard-only browser traversal - 2026-12-25

- Added `pnpm test:public-keyboard:browser` using the existing authorized Edge CDP session and local optimized production server.
- PASS: 230/230 visible focus stops across all 10 Swahili/English public routes; every stop has an accessible name and visible keyboard focus indicator; no focusable controls are skipped; skip link is the first stop.
- PASS: mobile menu opened using Enter, navigated using Tab, closed using Escape and restored focus to its toggle.
- Analytics POSTs were blocked. The development server's Next.js dev portal caused false positives in an initial exploratory run; the authoritative production-server run passed. No application defect was identified by that failed harness run.
- Native 200% browser zoom now PASSes on all 10 public routes; exhaustive contrast review, manual keyboard/screen-reader review and staging remain INCOMPLETE. No staging or production changes.

## P1.2 native browser 200% zoom acceptance - 2026-12-25

- Verified actual Microsoft Edge page zoom at 200% in a dedicated temporary browser profile, using native browser keyboard shortcuts. The profile's pre-zoom devicePixelRatio was 1.5 and became 3.0 at 200%; CSS viewport was 514px (versus 1028px at baseline).
- PASS: all 10 public routes (`/sw`, `/en` and their About, Ministries, Church Life and Resources pages) retained one H1, correct document language, collapsed mobile navigation and visible menu toggle.
- PASS: root and body scroll widths equaled the available client width on all 10 routes; no horizontal page scrolling and no text range extended beyond the viewport.
- Some decorative section backgrounds have contained internal scroll width from oversized pseudo-element artwork. This did not create page-level scrolling or clip any text; no CSS change was warranted.
- Analytics POSTs were blocked. The temporary Edge profile, temporary audit scripts and local production server were removed/stopped after verification. No staging or production changes.
- Native 200% browser zoom: PASS. P1.2 remains IN PROGRESS pending exhaustive contrast review, manual assistive-technology/screen-reader review, human Swahili review and staging acceptance.

## P1.2 rendered contrast audit - 2026-12-25

- Exploratory rendered scan covered 10 Swahili/English public routes at 1280px and 390px in light and dark themes (3,096 text samples). It surfaced 164 potential low-contrast pairs and 40 unresolved image/opacity backgrounds.
- Candidate examples and method limitations are recorded in `docs/security/PUBLIC_CONTRAST_AUDIT.md`. The figures are not unique confirmed defects; nearest-solid-ancestor inference can misclassify photo overlays and layered sections.
- Temporary CSS override experiment was reverted; no unverified contrast styling remains. Full rendered contrast review remains INCOMPLETE and requires candidate-by-candidate background verification, grouped token fixes and a rerun.
- No staging or production changes.
## P1.2 targeted rendered contrast follow-up - 2026-12-25

- Corrected shared public header metadata, inactive language control, active navigation, dark-section kickers and direction-card body text, including explicit dark-theme overrides. Verified the scripture-section label on its actual light background and corrected the selector separately.
- Added source contrast assertions and an Edge rendered-browser test. PASS: seven source-level color-pair assertions and 76 visible rendered samples across all 10 Swahili/English public routes in both themes.
- Public locale contract, public responsive contract, TypeScript and Next.js 16.5.2 production build (104 routes) PASS.
- This is targeted validation, not exhaustive conformance. Remaining P1.2 gates: 40 exploratory image/opacity cases require manual verification; full screen-reader/assistive-technology review, human Swahili sign-off and staging acceptance remain INCOMPLETE.
- No staging or production changes.

## P1.8 local cron and email regression re-verification - 2026-12-25

- Re-ran the campaign delivery policy suite: PASS, including default-off campaign gate, transaction-pooler advisory lock, just-in-time consent check, bounded send options, privileged uncertain-outcome retry and summary classification.
- Re-ran cron authentication/configuration/idempotency suites: PASS. All four schedules map to authenticated GET routes with distinct locks, grants and mandatory run tracking; bearer auth rejects weak/mismatched credentials and query/header bypasses.
- Re-ran PostgreSQL advisory-lock integration: PASS across independent connections, distinct job locks, shared runtime/migration roles, commit/rollback, overlap response and lost-session cleanup. Simulated job/commit/rollback/pool failures were expected fault-injection cases.
- Re-ran cron observability integration: PASS. Run start/completion failures are surfaced; temporary test transaction rolled back cleanly.
- Re-ran unsubscribe and Resend webhook suites: PASS for opaque member/email-bound tokens, POST-only one-click unsubscribe, signature/replay/body validation, recipient binding, duplicate-event idempotency, permanent/transient bounce behavior, complaint suppression and atomic audit rollback. Webhook database tests used connection-local temporary tables only.
- pnpm typecheck, targeted ESLint for touched cron/email/campaign implementation and test files, and git diff --check: PASS.
- This is local code/integration evidence only. Migration 0045 and required runtime grants remain unapplied; hosted Resend credentials/domain/webhook, staging deployment/configuration and controlled delivery/scheduled-run verification remain BLOCKED. Campaign sending remains default-off. No staging or production access, DDL, email delivery, deployment, commit or push.


## P2.4 first local quality-gate slice - 2026-12-25

- Added `pnpm quality:ci`, backed by `scripts/run-quality-gate.mjs`, as the maintained cross-platform release command. It runs source ESLint, TypeScript, workflow contract, public locale/encoding/responsive/visitor/resource-rights contracts, media-rights policy, public API abuse/body-limit checks, cron auth/config/idempotency, unsubscribe, Resend webhook signature/schema, public contrast tokens, security-header policy, migration checksum, 315 authorization assertions, member/media audit policy and the optimized production build.
- Added `.github/workflows/quality.yml` for pull requests, main pushes and manual dispatch, using pinned pnpm 12.10.0, Node 22, read-only repository permissions and CI-only placeholder auth/database configuration. It does not connect to a real database or send email.
- Updated the existing GitHub Pages workflow so the same quality command must pass before its build/upload/deploy steps. A failed required check now stops that workflow before publication. The existing Pages deployment path was not removed or otherwise redesigned.
- Expanded `test:workflow-toolchain` to verify both workflow triggers, pinned package-manager version, least-privilege quality permissions, package command registration, deployment gate ordering and exclusion of staging/import/live-email tasks.
- Fixed six pre-existing source-lint errors in internal admin navigation by using Next.js `Link` for internal page navigation. Native anchors remain for authenticated CSV downloads and the lint exception is scoped to those export links.
- Fixed a time-sensitive media-rights test fixture: the previously hard-coded 2026-12-25 future date became relative to the test clock, so the future-permission rejection remains correct after that date.
- Verification: `pnpm quality:ci` PASS, 22 checks including full source lint, TypeScript, 20 focused contract/security/authorization tests and Next.js 16.5.2 production build generating all 104 routes. `test:workflow-toolchain` PASS confirms the deployment gate is ordered before the existing deployment build. `git diff --check` PASS.
- Boundary: local execution is PASS; actual GitHub Actions execution is not yet observed because no push/PR was made. Browser E2E coverage for visitor/member/attendance/finance/publishing and operational monitoring/alerts remain INCOMPLETE. Database-dependent integration tests and all staging/live-email workflows are deliberately excluded from this no-secrets CI gate.
- No staging or production systems, database migrations, real email delivery, deployment, commit or push were performed.


### P2.1 local navigation foundation - 2026-12-25
- Reorganized the permission-filtered admin navigation into Today (dashboard), People, Gatherings, Care, Publish, Money, Reports and Settings work areas. Ministries sit with People; attendance with Gatherings; pastoral care and member requests with Care; content and communication with Publish; automations with Settings.
- Kept navigation visibility permission-driven and sequential to avoid exhausting bounded database session pools. Empty groups are hidden. No permissions were granted or broadened by the navigation refactor.
- Restricted website engagement navigation, dashboard data loading and the analytics page itself to super administrators and church administrators. This removes website statistics from pastor/secretary/finance roles that only have general report access.
- This is the navigation foundation only. The task-first role-specific dashboard, due-today queues and member-facing dashboard remain INCOMPLETE; event management remains inside Publishing Studio because the app has no separate gatherings/events route.


- 2026-12-25 follow-up slice: added a permission-gated Today work panel backed by the existing due-visitor query. It shows up to five due/overdue visitor follow-ups with scheduled date and contact-consent status, linking to each visitor record and the full due queue. If the detailed query fails, the dashboard reports the queue as unavailable rather than showing a false zero. No new tables, migrations, permissions or writes.

### P2.1 pastoral-care task queue slice - 2026-12-25
- Added a dedicated read-only repository query for open pastoral cases. It returns a total count and at most five queue rows, ordered by priority and due date. The dashboard receives only case number, type, priority, status and due date; it does not load member names, case summaries, prayer text or pastoral notes.
- Queue loading is gated by the existing `pastoral_care.read` permission. The permission is already limited to the pastor and super administrator roles; no role grants or access scope were broadened. Accounts without the permission never execute the query and receive no pastoral queue data.
- Query failures render an explicit unavailable state, not a false zero. The full pastoral-care workspace remains the destination for authorized follow-up.
- Local source/type/lint checks are recorded below. Database-backed queue behavior and role-by-role browser verification remain INCOMPLETE; no staging or production access was performed.

### P2.1 secretary task queue slice - 2026-12-25
- Added a dashboard queue for standard member service requests awaiting review. It returns request number, request type, status and submission date only. The query explicitly excludes `confidentiality='pastoral'`; no member identity, subject, details, decision notes or staff notes are loaded.
- Added a read-only attendance queue for open sessions scheduled from the current Tanzania-local date onward. It returns session title/date/time and aggregate check-in count, with no attendee records or personal data.
- Both queries execute only when the current account has the existing `service_requests.read` or `attendance.read` permission. Query failure is represented as unavailable, not as zero.
- Local TypeScript, targeted lint and diff checks are required. Database integration and browser role verification remain pending. No schema/permission changes or staging/production activity.


### P2.1 ministry-leader dashboard scope slice - 2026-12-25
- The dashboard now passes the signed-in user ID into the existing ministry listing query for `ministry_leader` accounts. That query returns only active ministries where the user has an active leader or assistant-leader assignment linked to an active, non-deleted member record. Other roles retain the existing church-wide ministry overview according to their current permission.
- Ministry leaders see a dedicated ?My assigned ministries? heading and only aggregate member/activity counts for those assigned ministries. The dashboard links to the existing ministry workspace, which applies the same assignment scope. No member personal records, new permissions, migrations or write operations were added.
- This closes the dashboard data-scope gap for the ministry overview. Database-backed role tests and browser verification remain pending.


### P2.1 finance-officer dashboard queue slice - 2026-12-25
- Added a finance-officer-only dashboard work queue using aggregate counts from the existing expense ledger: submitted expenses awaiting independent approval and approved expenses awaiting payment.
- The query excludes expenses submitted by the signed-in officer from both actionable counts, and excludes expenses already approved by that officer from the payment queue. It returns no donor, vendor, receipt, description or transaction-level details.
- Existing `expenses.read` permission gates the query; no finance permissions or approval rules were changed. Existing maker-checker rules remain authoritative in the finance workflows.
- Cash-period close/preparation remains in the finance workspace and was not duplicated on the dashboard. Database-backed tests and browser role QA remain pending.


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
- Extend semantic tokens through the active homepage, visitor information and analytics-consent styles. Preserve distinct source color values with separate semantic roles; do not flatten near-matching colors.
- Targeted responsive, contrast and token-reference checks pass. Full quality gate and browser acceptance remain the final checks; screenshot comparison remains incomplete.
- No staging, production, deployment, commit or push activity.

### P2.2 public website semantic-token migration - verification outcome, 2026-12-25
- `pnpm quality:ci` PASS (22 checks; 104 Next.js routes). Public responsive/accessibility and contrast-token checks PASS. Token audit reports 126 declarations, 119 references, zero undefined tokens. Diff check PASS.
- Browser responsive run: 70 combinations exercised; 15 dark-mode reload checks remain INCOMPLETE because the theme attribute was absent at measurement time. No root/body viewport overflow was reported in those cases. Screenshot comparison remains pending.
- No staging, production, deployment, commit or push activity.
- Final post-adjustment verification: `pnpm build` PASS (104 routes); public responsive and contrast contracts PASS; token reference audit PASS (126 declarations, 119 references, 0 undefined); `git diff --check` PASS.

### P2.2 public website semantic-token migration - production browser acceptance, 2026-12-25
- Local production browser keyboard traversal PASS: 10 Swahili/English routes, 230 focus stops, 0 failures; mobile menu focus and Escape behavior PASS.
- Rendered contrast browser test PASS: 80 samples across 10 routes and light/dark themes meet WCAG AA.
- Public accessibility browser test PASS: 10 routes; no unnamed links/buttons or missing image alt text.
- Public responsive browser test PASS on local production server: 70 page/viewport combinations, 0 failures, dark-theme persistence after reload PASS.
- Desktop/mobile light/dark screenshots reviewed. No obvious layout or palette regressions. No pixel-diff baseline was archived, so pixel-identical rendering is not claimed.
- Dev-server keyboard test's 31 Next.js development portal false positives were not patched in app code; production build keyboard test passes.
- No staging, production deployment, commit or push activity.
- Follow-up homepage token slice: remaining on-brand text, border, caption, hover and approach-heading colors migrated to semantic roles. Token audit: 139 declarations, 134 references, zero undefined.
- Final verification: `pnpm quality:ci` PASS (22 checks, optimized build, 104 routes); production browser responsive PASS (70/70), keyboard PASS (10 routes, 230 focus stops, 0 failures), rendered contrast PASS (80 samples, WCAG AA). Desktop/mobile light/dark screenshots recaptured; no visible palette/layout regression found.

### P2.2 public semantic-token migration and visual acceptance - final local QA, 2026-12-25
- Homepage public palette now uses semantic roles for on-brand text, captions, kickers, borders, hover surfaces and primary CTA surface/text. Values were preserved where the migration was intended to be visual-only; the dark-mode primary CTA explicitly retains its cream surface and dark-green text for readable contrast.
- Mobile-only visual defects found during screenshot inspection were corrected: the analytics-consent copy no longer retains a 360px flex basis when stacked, the hero background layer now fills the full hero height, and its decorative photo caption is hidden on mobile to avoid colliding with the hero footer.
- `pnpm quality:ci` PASS: 22 checks, lint, TypeScript, policy contracts and optimized Next.js production build; 104 routes generated.
- Final `pnpm build` PASS after the last mobile hero adjustment. Final production browser suite PASS: 70 responsive viewport checks, zero failures; 230 keyboard focus stops across 10 Swahili/English routes, zero failures; mobile navigation opens/closes with Escape and restores trigger focus.
- Final rendered contrast browser test PASS: 80 visible samples across 10 routes and both themes meet WCAG AA. Static token contrast test expanded to 10 foreground/background pairs, including the light/dark hero primary CTA, PASS.
- Screenshot/DOM review: mobile hero art and hero have matching heights; decorative caption no longer overlaps hero copy/footer; consent panel is 187px at 390x844 rather than 448px; screenshot review completed for desktop and mobile light/dark. No pixel-diff baseline was archived, so pixel-identical rendering is not claimed.
- Public accessibility browser check PASS across 10 Swahili/English routes: one H1 and expected landmarks per page; no unnamed links/buttons or missing image alt text.
- No staging, production deployment, commit or push activity. Local test server is stopped after QA.

## Evidence added 2026-12-25 - P2.3 first page-state slice

- Implemented root and locale-segment 404 pages, route-level error recovery and global error fallback. Retry/home actions are explicit; internal exception details are not displayed.
- Public state styles use the shared semantic token system and reflow to full-width actions on narrow screens.
- Added the page-state contract to quality:ci. Full quality gate PASS (23 checks) before the final locale-segment fallback refinement; after that refinement, page-state contract, TypeScript, targeted ESLint, production build (104 routes) and diff check PASS.
- Local production HTTP smoke PASS: root, /sw and /en unknown paths each returned 404 and the branded fallback. Current unknown /en fallback copy is Swahili; locale-specific not-found copy remains a small follow-up.
- P2.3 remains IN PROGRESS. Pagination/search/filtering, phone list treatment and common loading/empty/success/failure patterns have not been implemented.
- No staging or production changes, database/migration operations, deployment, commit or push.


## P2.3 follow-up - visitor directory pagination (2026-12-25)

- The admin visitor directory now reads a bounded 25-row server-side page rather than silently stopping at 250 records. Search, status and due filters are applied in SQL before count/page selection; Previous/Next links preserve filters.
- Total matching records and global due-follow-up totals are counted separately, so the due KPI remains stable while paging. The existing API response shape remains unchanged for compatibility.
- Added a focused source contract to the unified quality gate. Targeted visitor/page-state tests, TypeScript, ESLint and diff check PASS.
- Remaining: database-backed multi-page verification with synthetic fixtures, mobile-friendly list rendering, and the same pagination treatment for other capped lists. No staging or production changes.


## Verification update 2026-12-25

- Full pnpm quality:ci now passes 24/24 checks after the visitor pagination contract was added; the optimized build covers 104 routes. The two P2.3 contracts are included in the gate.
- No authenticated browser run or database-backed page-2 fixture verification was performed. Keep those checks pending rather than treating static tests as proof of live pagination.


## P2.3 follow-up - media library pagination (2026-12-25)

- Admin resource library now uses server-side pagination (24 per page) with a bounded repository query and bilingual Previous/Next navigation. Public resource KPI is counted across the full dataset, not the visible page.
- Existing public/private media APIs continue using their previous listMedia() contract. No changes to authorization, storage, or schema.
- Unified quality gate PASS: 25/25 checks, including the new media pagination contract and a 104-route production build. TypeScript and targeted ESLint PASS.
- Pending: multi-page DB fixture and authenticated browser verification; mobile card/list review. No staging or production changes.


## P2.3 follow-up - publications pagination (2026-12-25)

- Admin publications now use server-side pagination (24 per page), with an independent `sermonPage` parameter and bilingual navigation. The published-content KPI counts the complete dataset.
- The media and publications lists retain independent page state. Existing API list contracts are unchanged.
- Full unified quality gate PASS: 26/26 checks, including page-state, visitor, media and publication pagination contracts plus a 104-route production build. TypeScript and targeted ESLint PASS.
- Pending: authenticated browser verification and multi-page DB fixtures; mobile review of all list layouts. No staging or production changes.


### Completed local implementation: finance ledger pagination (2026-12-25)
- Giving and expense registers now use independent server-side pages with bounded SQL `LIMIT/OFFSET`, full record counts, 25-row default pages, and clamped page requests.
- Navigation preserves the other register's page. Existing repository list functions and API/export contracts are not removed.
- Quality gate: PASS, 26 checks. Database fixture and authenticated browser verification remain in the final verification batch.
- Environment boundary: local source only; no staging or production access, migration, deployment, commit, or push.


### Completed local implementation: attendance session pagination (2026-12-26)
- Attendance session directory now uses server-side pagination, total counts, page clamping, and search-preserving bilingual navigation.
- Existing attendance session expiry/audit behavior and legacy repository function remain intact.
- Added pagination regression contract to `quality:ci`. Full quality gate: PASS, 27 checks; optimized Next.js build and 104 static pages passed.
- Database fixture and authenticated browser verification remain in the final verification batch. No staging or production changes, migration, deployment, commit, or push.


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


### P2.4 follow-up - member notification history pagination (2026-12-26)
- Replaced the fixed latest-100 notification read with a dedicated database-backed page query (25 records per page, capped at 100), full count, stable newest-first ordering and page clamping.
- All, unread and read filters are applied in SQL before pagination. Count and page queries are scoped to the authenticated recipient user ID; the unread badge count covers the full recipient dataset.
- Member notification filters and Previous/Next navigation preserve the selected filter. Mark-read and mark-all actions retain the existing permission-checked API paths and update the visible list/count without requiring a manual reload.
- Added a focused source contract to `quality:ci`. Full quality gate PASS: 32 checks, including TypeScript, lint, authorization/security contracts and optimized Next.js build (104/104 static pages). Database fixtures and authenticated member browser verification remain pending for the final verification batch.
- No schema/migration, staging, production, deployment, commit or push activity.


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


### P2.3 follow-up - member announcement history pagination (2026-12-26)
- Replaced the member announcements page's fixed latest-200 query with database-backed pages of 20 records, full recipient-scoped counts, stable newest-first ordering and bounded page clamping.
- Count and page queries share the same publication, expiry and active-member/ministry-target visibility predicate. Added Swahili range totals and Previous/Next navigation.
- Kept the authenticated API's existing response shape and legacy list method unchanged. Added `test:member-announcement-pagination` to the unified quality gate.
- Focused contract, ESLint, TypeScript and `git diff --check`: PASS. Full `pnpm quality:ci`: PASS, 38 checks, including optimized Next.js production build and 104/104 static pages.
- Database multi-page fixtures and authenticated member browser verification remain pending. No schema/migration, staging, production or deployment activity.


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
- Active public homepage colors in `globals.css`, all hexadecimal color utilities in the four admin visitor screens, and remaining analytics-consent component shadow/foreground colors now reference FPCT semantic tokens.
- New visitor and consent token values match the previous literals exactly in both light and dark themes. This is a token-only migration; P2.2 remains IN PROGRESS for the wider design-system work and any remaining non-targeted legacy styles.
- Focused contracts, targeted lint, TypeScript and diff checks passed. Full `pnpm quality:ci`: PASS, 38 checks; optimized Next.js build generated 104/104 static pages.
### P2.2 next local slice - admin dashboard semantic colors
- Tokenize shared dashboard table links, quick-link icons, footer accent and empty-state copy, plus the dark-theme icon/progress/table/status/language state colors.
- Preserve exact current light/dark values. Include a focused token contract in the full CI gate. Do not mass-replace all 1,027 admin arbitrary color classes; migrate bounded components with visual-regression safeguards.
### P2.2 next local slice - engagement analytics semantic colors (2026-12-26)
- Replace literal color utility classes in the admin engagement analytics page and client with semantic analytics tokens, preserving exact values and behavior.
- Add the analytics token contract to the existing semantic-token regression test. Keep website analytics access restricted; this slice changes styling only.
- 2026-12-26 completion evidence: all 17 analytics semantic token values match the prior literals exactly; no arbitrary hexadecimal color utility classes remain in the analytics page/client. `test:admin-semantic-tokens`, targeted ESLint, TypeScript, `git diff --check` and full `pnpm quality:ci` PASS (39 checks; Next.js build generated 104/104 static pages). Wider P2.2 remains IN PROGRESS. No staging/production/database/deployment changes.

### P2.2 next local slice - attendance directory semantic colors (2026-12-26)
- Tokenize the attendance directory's existing light palette without changing query, permission, pagination, export or check-in behavior. Keep reports, session creation and CSV import as separate follow-up slices.
- 2026-12-26 evidence: all 28 original color values are represented by semantic tokens; no hex literals remain in `src/app/admin/attendance/page.tsx`. Focused semantic-token contract, targeted ESLint, TypeScript and `git diff --check` PASS. No browser, staging or production verification.

### P2.2 next local slice - attendance reports semantic colors (2026-12-26)
- Migrate the report page's remaining literal colors to the attendance semantic palette. Keep report calculations, scope, authorization and explanatory copy unchanged.
- 2026-12-26 evidence: no hex color literals remain in attendance reports. Full quality gate PASS (39 checks; 104/104 static pages); report-specific token assertions, targeted ESLint, TypeScript and `git diff --check` PASS. Browser visual review remains pending. No staging or production access.

### P2.2 next local slice - attendance session creation page (2026-12-26)
- Adopt existing attendance semantic tokens on `/admin/attendance/new`; preserve its permission gate, timezone/date handling and form workflow.
- 2026-12-26 evidence: six original color utilities now use shared attendance tokens. Focused semantic-token regression, targeted ESLint, TypeScript and `git diff --check` PASS; no hex color literals remain. No browser or staging QA.

### P2.2 next local slice - attendance CSV import selection (2026-12-26)
- Reuse the attendance semantic palette on the session-selection step for CSV import; leave upload, parsing, duplicate detection and record creation untouched.
- 2026-12-26 evidence: nine original color utilities now use shared attendance tokens. Focused semantic-token regression, targeted ESLint, TypeScript and `git diff --check` PASS; attendance directory-wide scan reports zero remaining hex literals in TS/TSX files. No browser or staging QA.

### P2.2 next local slice - attendance register and CSV import workflow (2026-12-26)
- Apply the shared attendance palette to the session register, per-session import page and CSV import component. Preserve all data, permission, check-in and import workflows; do not restyle semantic success/error state utilities.
- 2026-12-26 evidence: attendance register and both CSV import screens/components now use semantic tokens. Focused contract, targeted ESLint, TypeScript and `git diff --check` PASS. Directory-wide scan: zero hex literals in all attendance TS/TSX files. No behavior, browser or staging changes.

### P2.2 next local slice - ministry workspace semantic colors (2026-12-26)
- Tokenize ministry directory, create form and CSV import selection while preserving the existing role gates, scoped data and create/import workflows.
- 2026-12-26 evidence: all 17 ministry semantic token values match original literals; ministry directory scan confirms zero remaining hex color literals in TS/TSX files. Focused token contract, targeted ESLint, TypeScript and `git diff --check` PASS. No role, data, create or import behavior changed.

### P2.2 next local slice - pastoral care and service request workspace headers (2026-12-26)
- Reuse shared admin workspace tokens for the care and request page shells. Do not modify sensitive data scopes, audit logging, assignment or review behavior.
- 2026-12-26 evidence: shared care/request page shell migrated; focused semantic-token contract, targeted ESLint, TypeScript and `git diff --check` PASS. Zero hex color literals remain in these two page shells. No permission, data, audit or workflow changes.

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

## Evidence added 2026-12-26 - P2.2 content form semantic-token slice
- Migrated content CSV import landing, event creation, publication creation, event report editor and publication edit form from arbitrary hexadecimal color utilities to existing shared semantic tokens plus --fpct-content-action-muted:#526b58;.
- Preserved original colors, endpoints, form actions and editor behavior. Regression coverage added for zero remaining arbitrary hex utilities in the five migrated files and key workflow wiring.
- This is a local styling-only change. Browser/theme visual QA remains outstanding; P2.2 remains IN PROGRESS.

## Evidence added 2026-12-26 - P2.2 Content Studio semantic-token migration
- Migrated remaining Content Studio dashboard, media management, event registration roster and waitlist color utility classes to shared semantic tokens or new tokens retaining exact original values.
- Regression coverage recursively checks all Content Studio TS/TSX files for zero remaining arbitrary hexadecimal utility classes and confirms content export, media upload, publication rights, visibility, recovery, deletion, registration and waitlist wiring.
- Local-only styling changes. Browser/theme visual QA remains outstanding; P2.2 remains IN PROGRESS.

- 2026-12-26: Completed the Members workspace semantic-token migration as a styling-only slice. Preserve the current palette and workflow behavior; include the four member pages in the recursive Admin Studio color-literal inventory and final browser visual QA.

- 2026-12-26: Shared Admin Studio dashboard, CSV importer, error and loading components now use semantic color tokens. These components complete the current source-level sweep of admin TS/TSX color utility literals; browser visual QA remains a separate final gate.

- 2026-12-26: Migrated remaining shared Admin Studio global CSS color literals to exact-value semantic tokens, including the management shell, dark theme, authentication and reports/print styles. Keep browser light/dark visual QA as a required final acceptance gate.


### P2.3 follow-up - ministry directory search and pagination (2026-12-26)
- Added a dedicated server-side ministry directory query with 24 records per page, a full filtered count, a 100-character search bound, deterministic ordering and requested-page clamping.
- The /admin/ministries directory now searches ministry name/number and preserves the query across Previous/Next navigation. Existing read permission, ministry-leader assignment scope, create/import/export actions and detail links remain in place.
- Kept the legacy listMinistries() function unchanged for existing dashboard and API callers; this slice changes only the admin directory's data source.
- Verification: ministry directory pagination contract PASS; existing ministry activity pagination contract PASS; targeted ESLint PASS; TypeScript PASS; package JSON parse PASS; git diff --check PASS.
- Database-backed multi-page fixture and authenticated browser verification remain INCOMPLETE. No migration, local/staging/production database mutation, staging access, deployment, commit or push.


### P2.3 follow-up - admin event calendar pagination (2026-12-26)
- Replaced the Content Studio event dashboard's fixed 300-row read with separate database-backed pages for upcoming events and the event archive (10 rows per section page), independent totals, bounded page parsing/clamping and deterministic date/creation/ID ordering.
- Both event sections preserve their own page position while navigating, and retain the current media/publication page positions. Dashboard event totals now use full-dataset counts rather than the visible page size.
- Kept legacy listEvents() unchanged for the public events API and member dashboard; registration counts, event editing/reporting, registration management and export behavior remain wired to their existing workflows.
- Added test:admin-event-pagination to package scripts and quality:ci. Focused admin-event pagination contract, existing member-event pagination contract, targeted ESLint, TypeScript and git diff --check PASS.
- Database-backed page-2 fixtures and authenticated browser verification remain INCOMPLETE. No migration, database mutation, staging, production, deployment, commit or push.


### P2.3 follow-up - email campaign history pagination (2026-12-26)
- Replaced the Communication Studio campaign history's fixed 100-row read with a dedicated server-side page query (25 rows by default, bounded to 100), full campaign count, clamped page number and deterministic created_at/ID ordering.
- Recipient delivery metrics remain aggregated per campaign on the database page query. The email-campaign read permission still gates access; draft editing, the default-off sending gate, 100-recipient send cap and uncertain-delivery retry controls remain unchanged.
- Added independent `campaignPage` navigation and a `tab=email` deep link. Campaign navigation preserves the announcement page; announcement navigation preserves the campaign page. The legacy `listEmailCampaigns()` contract remains unchanged for other callers.
- Added `test:admin-email-campaign-pagination` to `quality:ci`. Campaign pagination and existing announcement pagination contracts PASS; targeted ESLint, TypeScript, package JSON validation and `git diff --check` PASS.
- Database-backed page-2 fixture and authenticated browser verification remain INCOMPLETE. Full quality gate not rerun for this isolated slice. No staging/production/database/migration/deployment/commit/push activity.

## Evidence added 2026-12-26 - P0.1 public resource exposure re-verification

- Recomputed SHA-256 for the 10 externally quarantined publication files against SHA256SUMS.txt: 10 PASS, 0 FAIL. The quarantine remains outside the repository and no item was restored.
- Re-inventoried the repository public/ directory (16 files) and tracked public files: no publication/document formats are present.
- Removed the empty legacy static resource-card renderer and its import from PublicPageContent.tsx; the public Resources page no longer generates /Resources/... links and retains the database-backed library.
- Added listPublicLibraryMedia() for the public API. It excludes media rows referenced by the configured church logo or favicon, preserving those identity assets for site chrome while keeping them out of the downloadable resource listing.
- Extended test:public-resource-rights to guard the static-catalogue removal and brand-media exclusion query/API wiring.
- Local verification: pnpm run test:public-resource-rights PASS; targeted ESLint PASS; pnpm typecheck PASS; git diff --check PASS. Production build pending.
- No database rows, storage objects, migrations, staging resources, Vercel configuration, deployments or production resources were changed. Database-backed API behavior and staging inventory remain unverified. P0.1 remains IN PROGRESS until rights evidence, logo ownership approval and staging inventory are complete.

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

### P2.3 follow-up - pastoral care and prayer request pagination (2026-12-26)
- Replaced the Care workspace's fixed 300-row prayer request and pastoral case reads with independent 20-row database pages, full matching counts, requested-page clamping and deterministic ordering.
- Prayer count/page predicates retain the existing caller scope and confidentiality filter. Member/own-request results continue to suppress internal response notes and assignment details; church-admin results remain restricted to leadership-confidentiality records.
- Pastoral case pagination retains the existing authorized `pastoral_care.read` gate. The lateral note aggregation keeps the original actor-specific visibility rule: pastoral notes remain visible to authorized pastoral staff, while case-team notes remain limited to the assigned user, case opener or note creator.
- Prayer and case queues have independent Previous/Next navigation; changing one page preserves the other queue's page. Access audit metadata now records visible row count, full result count and current page. The existing API list functions and response shapes remain unchanged.
- Added `test:pastoral-care-pagination` to the unified quality gate. Database-backed multi-page fixtures and authenticated browser verification remain pending. No schema/migration, database mutation, staging, production, deployment, commit or push.

### P2.3 follow-up - pastoral care and prayer request pagination (2026-12-26)
- Replaced the Care workspace's fixed 300-row prayer request and pastoral case reads with independent 20-row database pages, full matching counts, requested-page clamping and deterministic ordering.
- Prayer count/page predicates retain the existing caller scope and confidentiality filter. Member/own-request results continue to suppress internal response notes and assignment details; church-admin results remain restricted to leadership-confidentiality records.
- Pastoral case pagination retains the existing authorized `pastoral_care.read` gate. The lateral note aggregation keeps the original actor-specific visibility rule: pastoral notes remain visible to authorized pastoral staff, while case-team notes remain limited to the assigned user, case opener or note creator.
- Prayer and case queues have independent Previous/Next navigation; changing one page preserves the other queue's page. Access audit metadata now records visible row count, full result count and current page. The existing API list functions and response shapes remain unchanged.
- Added `test:pastoral-care-pagination` to the unified quality gate. Database-backed multi-page fixtures and authenticated browser verification remain pending. No schema/migration, database mutation, staging, production, deployment, commit or push.

### P2.2 follow-up - admin dashboard semantic colors (2026-12-26)
- Verified the existing dashboard token migration in the working tree: table links, quick-link icons, footer accent and empty-state copy use dedicated semantic tokens; dark-theme icon/surface/accent, progress track, table heading, active status and language-selection colors use dedicated dark-theme tokens.
- All migrated token values match the original CSS literals exactly. No dashboard component logic, data, permissions or interactions were changed in this verification slice.
- `pnpm run test:admin-semantic-tokens`: PASS, including all dashboard light/dark assertions. The same contract was included in the full `pnpm quality:ci` run for the immediately preceding P2.3 implementation: 44 checks PASS; optimized Next.js production build generated all 56 static pages. `git diff --check`: PASS.
- Dashboard browser visual/theme review remains pending. No staging/production/database/deployment/commit/push activity.

**P2.2 local evidence (2026-12-26):** Ministry detail route and interactive workspace migrated to shared semantic tokens with exact original colors preserved. Assignment, activity, attendance, pagination and permission behavior unchanged. Focused token regression, targeted ESLint, TypeScript and diff check PASS. Manual light/dark visual review remains outstanding.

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

### P2.2 member account security and access semantic-token migration (2026-12-26)
- Migrated member password/session security controls, account invitation and verified-account linking controls to semantic CSS tokens. All 23 token values preserve the original rendered palette; no layout, API, permission or account behavior changes.
- Extended the semantic-token regression test to assert original values, absence of component hex literals and preservation of password/session, invitation and account-linking workflows.
- `pnpm run test:admin-semantic-tokens` PASS (30 semantic-token/workflow groups); targeted ESLint PASS; `pnpm run typecheck` PASS; `git diff --check` PASS. No hexadecimal color literals remain in the three migrated components. Browser light/dark visual acceptance remains part of the consolidated member-area review. No database, staging, production, deployment, commit or push activity.

### P2.2 member account claim semantic-token migration (2026-12-26)
- Migrated the member account claim/linking page to 15 semantic CSS tokens, preserving the original palette and layout.
- Added regression assertions for exact token values, no component hex literals, verified-email gate, claim POST endpoint, already-linked handling and refresh behavior.
- `pnpm run test:admin-semantic-tokens` PASS (31 groups); targeted ESLint PASS; `pnpm run typecheck` PASS; `git diff --check` PASS; no hex color literals remain in `MemberAccountClaim.tsx`.
- No authentication, linking, data, permission, staging or production behavior changed.

### P2.2 member role manager and sign-out semantic-token migration (2026-12-26)
- Migrated the super-admin role assignment panel and member sign-out link to nine semantic CSS tokens, preserving their original palette.
- Added regression checks for exact values, no component hex literals, role API/save behavior, elevated-role label and auth sign-out/redirect behavior.
- Semantic-token regression suite PASS (32 groups); targeted ESLint PASS; TypeScript PASS; `git diff --check` PASS. No hex color literals remain in either component.
- No role policy, session or navigation behavior changed; no staging/production or Git operations.

### P2.2 member self-profile semantic-token migration (2026-12-26)
- Migrated the member self-service profile to 13 semantic CSS tokens, preserving its existing palette.
- Added regression checks for exact values, no component hex literals, PATCH fields, email-consent change handling, preferred language and protected official-record correction flow.
- Semantic-token regression suite PASS (33 groups); targeted ESLint PASS; TypeScript PASS; `git diff --check` PASS. No hex color literals remain in `MemberSelfProfile.tsx`.
- No profile API, consent, privacy or authorization behavior changed; no staging/production or Git operations.

### P2.3 follow-up - ministry report reviewer pagination (2026-12-26)
- Replaced the reviewer queue's fixed 500-row report read with a dedicated database-backed page query: 25 reports by default, hard cap 100, full count, bounded/clamped page number and deterministic ordering by reporting period, ministry name and report ID.
- The API continues to require an authenticated session and `reports:read`; only the existing reviewer roles receive the paginated review queue. Ministry leaders retain the existing assignment-scoped own-report query and report-writing flow.
- Added bilingual Previous/Next controls, current page and full report count to the reviewer workspace. Saving or reviewing a report refreshes the current page; no review action or report status transition changed.
- Added `test:ministry-report-pagination` to package scripts and the unified quality gate. Focused contract, targeted ESLint, TypeScript and `git diff --check`: PASS. Full quality gate is running. Database-backed multi-page fixture and authenticated browser verification remain outstanding.
- No schema/migration, database mutation, staging, production, deployment, commit or push.

- Scope limitation: this slice removes the cap from the reviewer queue only. The ministry-leader own-report list still uses its existing 500-row scoped query because the current client also uses it for selected-period report hydration and goal-trend calculation. Removing that separate cap requires splitting paged history from current-report/trend context and remains a follow-up.

### P2.3 follow-up - ministry leader report history pagination (2026-12-26)
- Replaced the ministry leader's unbounded-by-page 500-row response with a dedicated 25-row database page, full count, clamped page number and deterministic period/ministry/ID ordering. The SQL count and page query both retain the authenticated user's active leader/assistant-leader assignment scope and active membership predicate.
- Split selected-period report hydration and goal trends from history. A new authorized context query returns only the selected ministry/month's editable report and the most recent 12 submitted/approved points per goal/unit. The trend query is scoped to the ministry after the existing active-leader check; draft goals remain excluded.
- Ministry leaders now have independent bilingual Previous/Next history controls. Changing history pages does not change the selected month, editable report, or goal-trend data. Ministry selector/month changes explicitly reload the scoped context; superseded requests are aborted.
- Reviewer pagination and review actions remain unchanged. The old unpaged leader list function has no remaining call sites.
- Verification: pagination regression PASS; targeted ESLint PASS; TypeScript PASS; full `pnpm quality:ci` PASS (45 checks, production build, 56 static pages); `git diff --check` PASS. Authenticated browser verification and live multi-page database fixture verification remain outstanding.
- No schema/migration, database writes, staging, production, deployment, commit or push.


### P2.4 follow-up - privacy-safe operational event logging (2026-12-26)

- Added a provider-neutral structured JSON operational event emitter with a strict allowlist for the four scheduled jobs and Resend webhook database/persistence failures.
- Cron and webhook failure handlers now emit stable event names and operation identifiers without serializing thrown errors, request headers, provider payloads, email addresses, member data or pastoral data. Existing automation-run history and HTTP responses remain unchanged.
- Added a regression test that verifies the JSON schema and timestamp, checks the supported event categories, and injects secret/PII-bearing unexpected properties to prove they are not serialized. Registered it in quality:ci.
- This provides privacy-safe application log events, not a hosted alerting integration. Log retention, alert routing, database/storage health probes, browser E2E coverage and live alert demonstration remain INCOMPLETE pending provider/ownership decisions. No provider credentials or new external services were configured.
- Local-only implementation. No database, migration, staging, production, deployment, commit or push.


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

### P2.4 follow-up - controlled dependency health failure tests (2026-12-26)

- Extracted dependency status evaluation into an injectable health-check function. The production endpoint still runs database and media probes concurrently and returns the same minimal HTTP 200/503 contract.
- Added isolated tests for healthy state, database-only failure, media-only failure and simultaneous failure. Tests inject rejected promises and never contact PostgreSQL, Supabase, staging or production.
- Verified each failed dependency emits exactly one allowlisted event and that injected database credentials, storage object names and member-file identifiers are absent from logs.
- Added the test to `quality:ci`; live provider connectivity, timeout behavior, hosted log retention and alert routing remain separate acceptance items.
- Local-only; no database writes, migrations, external storage requests, staging, production, deployment, commit or push.
- Verification update (2026-12-26): focused health failure tests and operational-event regression PASS; targeted ESLint PASS; TypeScript PASS; `git diff --check` PASS; full `pnpm quality:ci` PASS (47 checks, including full source lint, TypeScript, authorization/security contracts and optimized Next.js build with 56/56 static pages). No staging/production access, DB writes, migrations, external storage requests, email sends, deployment, commit or push.

### P2.4 follow-up - provider-neutral operational alert contract (2026-12-26)

- Added a pure alert planner that maps allowlisted operational events to fixed alert titles/summaries, explicit routes (infrastructure, scheduled operations, communications, content operations), and severity. Database/media health failures are critical; other operational failures are errors.
- Each event/operation pair receives a stable deduplication key and a 15-minute provider hint. Repeated occurrences preserve the same key while retaining the latest occurrence timestamp; distinct operations remain independently identifiable.
- The planner accepts only the sanitized operational event record. It does not include arbitrary exception/provider text, recipient/member identifiers, request data or storage object metadata. It performs no network I/O and does not implement local in-memory suppression.
- Added regression coverage for every event family, routing, severity, stable deduplication identity and privacy-safe payload shaping; registered the test in `quality:ci`.
- Provider adapter, provider selection, notification dispatch/retries and a live alert demonstration remain intentionally unimplemented pending an approved provider and configuration. Durable incident state and cooldown deduplication are implemented separately below.
- Initial verification (2026-12-26): `pnpm test:operational-alerts`, `pnpm test:operational-events`, and `pnpm test:health-checks` PASS; full `pnpm quality:ci` PASS (48 checks), including optimized Next.js production build. The subsequent local database implementation and verification are recorded below; no provider or network delivery was exercised.


### P2.4 follow-up - durable operational alert incident deduplication (2026-12-26)
- Added migration `0047_operational_alert_incidents.sql` for a privacy-minimal incident ledger with one row per stable event/operation key, first/last occurrence timestamps, occurrence count, open/resolved state, and last successful notification timestamp.
- Added a PostgreSQL upsert repository. Repeated occurrences reuse the same incident row and increment its count; recurrence reopens resolved incidents. The notification cooldown is evaluated against persisted `last_notified_at`, and that timestamp is advanced only after a caller confirms an external notification was sent.
- Added explicit resolve and notification-mark operations. Cron, webhook, campaign, media and health failure paths now persist their allowlisted events through the application runtime role; persistence is best-effort and never replaces the original application failure. This is durable incident/deduplication state only: no provider delivery, automatic notification dispatch, retry worker, or live alert integration is introduced.
- The table stores only allowlisted event/operation identity, routing/severity and operational timestamps. It does not store member/recipient IDs, request bodies, provider payloads, exception text, tokens, filenames or message content. RLS and least-privilege runtime grants are added for the local app and an existing staging runtime role; no staging access was used.
- Added `test:operational-alerts:db`, guarded to `127.0.0.1:fpct_ararat_city_church_local` and the least-privilege `fpct_local_app` runtime role. It exercises the real event-persistence wrapper and RLS/grants; fixtures run inside a transaction and roll back.
- Migration and database verification are restricted to the local FPCT test database. No staging/production, email provider, deployment, commit or push activity.
- Verification (2026-12-26): migration dry-run executed inside a rollback transaction; migration runner applied only 0047 to the local database; read-only migration status confirms 47 applied and 0 pending. The database integration suite passed under `fpct_local_app`, including RLS/ACL, persistence, deduplication, cooldown, resolve/reopen and rollback checks. A final count confirmed 0 incident fixture rows remain.
- Full `pnpm quality:ci`: PASS, 48 checks; source lint, TypeScript and optimized Next.js production build passed (56/56 static pages). Focused operational alert/event/health tests and database integration tests PASS. No staging/production, provider delivery, deployment, commit or push.


### P2.4 authenticated incident-console browser QA - 2026-12-27
- Added a local-only authenticated browser test at `scripts/test-operational-alerts-authenticated-browser.mjs`, exposed as `pnpm test:operational-alerts:browser:local` (manual QA; intentionally excluded from CI because it requires the local app, local DB roles and CDP endpoint).
- The test creates temporary Better Auth super-admin and member accounts using the local database only, signs both in through the real sign-in endpoint, and inserts one unused allowlisted synthetic incident.
- Browser UI resolution through the visible Resolve incident control: PASS. Member resolution API authorization: HTTP 403 PASS. Resolved-filter browser visibility: PASS. Exactly one `operational_alert.resolved` audit row and persisted resolved state: PASS.
- Cleanup: PASS. Temporary users and sessions, synthetic incident and its audit row were deleted; browser cookies and temporary target were cleared/closed. The script rejects any database URL other than `fpct_ararat_city_church_local` with the expected local runtime/migrator roles.
- No production/staging access, external email, deployment, schema migration, commit or push during the QA run. P2.4 authenticated browser verification blocker is cleared; hosted alert delivery/provider, monitoring retention/routing and live external alert demonstration remain INCOMPLETE.

### P2.3 ministry report pagination database verification (2026-12-27)
- Added `pnpm test:ministry-report-pagination:db`, guarded to the approved local database `fpct_ararat_city_church_local` and the `fpct_local_app` / `fpct_local_migrator` roles. It refuses non-local hosts, any other database, or unexpected roles before connecting.
- Executed real PostgreSQL fixtures for reviewer and ministry-leader history: full counts, page boundaries, no overlap, descending deterministic ordering, page clamping, page-size bounds, active leader assignment scope, cross-ministry isolation, selected-period report hydration and latest-12 submitted/approved goal trends.
- Result: PASS. Cleanup PASS: temporary Better Auth user, member, two ministries, assignment and all 35 report fixtures were removed; the test verified no user/member/report leftovers.
- Direct `node` execution is not supported because the application TypeScript imports require the `tsx` loader; the registered package script uses `tsx`.
- Local database only. No staging/production, deployment, email, or production data changes.

### P2.3 visitor directory pagination database verification (2026-12-27)
- Added `pnpm test:visitor-pagination:db`, guarded to `fpct_ararat_city_church_local` and the expected local app/migrator roles. It rejects non-loopback hosts, another database, or unexpected roles before connecting.
- Exercised the real repository query against 65 temporary PostgreSQL visitor records: six-page traversal, no duplicate/missing rows, search matching, status filters, due-follow-up and archived filters, global due count, deterministic due-first ordering, empty results, page clamping and page-size bounds.
- Result: PASS. Cleanup PASS: all 65 temporary visitor records were deleted and the remaining fixture count was verified as zero.
- Local database only. No staging/production, external email, deployment or production data changes.

### P2.3 media library pagination database verification (2026-12-27)
- Stabilized the admin media-library page query with a unique secondary `id DESC` ordering after `created_at DESC`, preventing rows with equal timestamps from shifting unpredictably across page boundaries.
- Added `pnpm test:media-pagination:db`, guarded to the local FPCT test database and expected app/migrator roles. It inserts private metadata fixtures only; it does not create, upload, publish or modify stored files.
- Verified real database page sizes, total and public counts, three-page traversal, no overlap, fixture coverage, descending timestamp/ID tie-break ordering, page clamping and maximum page size.
- Result: PASS. Cleanup PASS: all 60 private metadata fixtures were removed and verified absent.
- Local database only. No public files, storage objects, staging, production or deployment were changed.

### P2.3 ministry directory pagination database verification (2026-12-27)
- Added `pnpm test:ministry-directory-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Exercised the real ministry page query with 52 temporary ministry rows, a linked temporary ministry-leader identity/member and an active leader assignment. Verified three-page traversal, no overlap, full counts, active/inactive/archive behavior, active-first/name ordering, page clamping, leader assignment scope, unassigned-user exclusion, member count and leader name hydration.
- Result: PASS. Cleanup PASS: all 52 ministries, the temporary member, assignment and auth user were removed; cleanup verification found no leftovers.
- Local database only. No staging/production access or existing account changes.

### P2.3 publication library pagination database verification (2026-12-27)
- Stabilized publication pagination with a unique `id DESC` tie-breaker after sermon date and creation timestamp, preventing equal-date/equal-time records from shifting between pages.
- Added `pnpm test:sermon-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified full and published totals, three-page traversal, no overlap, fixture coverage, descending sermon-date/creation-time/ID ordering, page clamping and maximum page size using 60 temporary sermon records.
- Result: PASS. Cleanup PASS: all 60 temporary sermon records were removed and verified absent.
- Local database only. No publication content, external media, staging, production or deployment was changed.

### P2.3 admin event pagination database verification (2026-12-27)
- Added `pnpm test:admin-event-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified the independent upcoming and past event queues against 60 temporary events: separate totals/pages, status/date classification, four-page past traversal, no overlap, stable ID tie-break ordering, clamping and registration counts that exclude cancelled registrations.
- Result: PASS. Cleanup PASS: all 60 temporary events and their related registration rows were deleted and verified absent.
- Local database only. No notification dispatch, external email, staging, production or deployment was triggered.

### P2.3 attendance session pagination database verification (2026-12-27)
- Added `pnpm test:attendance-pagination:db`, guarded to the local FPCT database and expected app/migrator roles. Before invoking the repository, the test verifies there are no pre-existing expired open sessions that its read-path expiry hook would close; the count was zero. All fixtures use closed/cancelled status.
- Verified three-page traversal, full counts, no overlap, deterministic ordering for equal session dates/creation timestamps, search isolation, attendance counts, QR availability state, empty results, clamping and page-size bounds using 60 temporary sessions and three attendance records.
- Fixed two defects exposed by the real database test: the page query now uses `id DESC` as a unique tie-breaker, and PostgreSQL date values are formatted using local calendar components rather than UTC components, preventing a one-day display shift in UTC+3.
- Result: PASS. Cleanup PASS: all 60 temporary sessions and three attendance records were removed and verified.
- Local database only. No existing expired session was changed, no audit event was generated, and no staging/production activity occurred.

### P2.3 member attendance history pagination database verification (2026-12-27)
- Added `pnpm test:member-attendance-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified real member-scoped attendance history with 67 temporary sessions/records across two linked member identities: three-page traversal, full count, cancelled-session exclusion, latest-session date, deterministic ordering, page clamping, page-size cap, empty results and strict member-to-member isolation.
- Result: PASS. Cleanup PASS: all 67 sessions, all 67 attendance rows, two temporary member records and two temporary auth users were removed and verified absent.
- Local database only. No existing member or attendance records were changed; no staging/production access.

### P2.3 member service-request history pagination database verification (2026-12-27)
- Added `pnpm test:member-service-request-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified real member history pagination with 67 synthetic requests across two linked member identities: three-page traversal, count, no overlap, newest-first ordering with ID tie-break, page clamping, maximum page size, empty results and strict `submitted_by` isolation.
- Added a unique staff-note sentinel to every fixture and confirmed the member projection does not return `staff_note`, assignee identity or member-name fields and never serializes the sentinel.
- Result: PASS. Cleanup PASS: all 67 requests, two member records and two temporary auth users were removed and verified absent.
- Local database only. No existing member/request records or staging/production data changed.

### P2.3 pastoral care and prayer pagination database verification (2026-12-27)
- Added `pnpm test:pastoral-care-pagination:db`, guarded to the local FPCT database and expected app/migrator roles. All fixture text and identities are synthetic.
- Verified member prayer history across two members, staff confidentiality filters (`pastoral` versus `leadership`), member submitter isolation, staff response/assignment field protection and member page bounds.
- Verified pastoral case pagination, full counts, no-overlap traversal and actor-scoped note visibility: assigned case owners and case openers see case-team notes; unrelated staff do not; a note author retains access to their own case-team note; pastoral notes remain visible to authorized pastoral staff.
- Result: PASS. Cleanup PASS: all 45 prayer requests, 25 pastoral cases, five notes, two member records and five temporary auth users were removed and verified absent.
- Local database only. No existing pastoral/prayer records, staging or production data changed.

### P2.3 admin service-request queue pagination database verification (2026-12-27)
- Added `pnpm test:admin-service-request-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified assigned-staff scope, standard versus pastoral confidentiality, unassigned standard queue visibility, pastor-wide scope, server-side search/status/type filters, scoped status summaries, deterministic priority/timestamp/ID ordering, page clamping and empty results using 45 synthetic requests across two members and two pastor identities.
- Result: PASS. Cleanup PASS: all 45 requests, two member records and four temporary auth users were removed and verified absent.
- Local database only. No existing service requests, member accounts or staging/production data changed.

### P2.3 admin email campaign history pagination database verification (2026-12-27)
- Added `pnpm test:admin-email-campaign-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified complete campaign history traversal and deterministic ordering using 30 temporary campaigns with 180 recipient outcomes. Confirmed delivered/delayed/bounced/complained/opened/clicked metrics, ordinary failures versus uncertain and skipped outcomes, recent sending count, attempt totals, earliest start, latest delivery error, clamping and page-size bounds.
- Result: PASS. Cleanup PASS: all 30 campaigns, 180 recipient rows and six temporary members were removed and verified absent.
- No email provider, webhook, queue, send/retry action or external delivery was invoked. Local database only.

### P2.3 member notification pagination database verification (2026-12-27)
- Added `pnpm test:member-notification-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified 75 synthetic notifications across two temporary members: three-page traversal, recipient isolation, unread/read/all filters, unread badge count, stable timestamp/ID ordering, invalid-filter fallback, clamping, page-size bounds and empty results.
- Verified recipient ownership on mutation: cross-member mark-as-read is rejected, while the owner can mark their own notification read and unread counts update accordingly.
- Result: PASS. Cleanup PASS: all 75 notification rows and two temporary auth users were removed and verified absent.
- Local database only. No existing notification or member account changed.

### P2.3 member event and registration history pagination database verification (2026-12-27)
- Stabilized upcoming event pagination with a deterministic `starts_at ASC, created_at ASC, id ASC` order so equal-start events cannot shift between pages.
- Added `pnpm test:member-event-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified independent upcoming-event and member-registration pages, published/future/registration-required eligibility, cancelled-registration history, active registration counts, per-member registration isolation, tie-break ordering, page clamping and missing-member behavior using two temporary member identities.
- Result: PASS. Cleanup PASS: all 36 events, 37 registrations, two member records and two temporary auth users were removed and verified absent.
- Local database only. No event notifications, email, waitlist offers, staging or production actions were triggered.

### P2.3 announcement history pagination database verification (2026-12-27)
- Added `pnpm test:announcement-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified admin history versus public eligibility using 60 temporary announcements: drafts and archived rows remain in admin history; expired published rows remain in history but are excluded publicly; only currently eligible published rows appear in the public query. Verified full traversal, no overlap, totals, page clamping and maximum page size.
- Result: PASS. Cleanup PASS: all 60 temporary announcements and any target rows were removed and verified absent.
- Direct database fixtures bypassed `createAnnouncement`, so no member notifications or audit events were generated. Local database only.

### P2.3 member announcement pagination database verification (2026-12-27)
- Added `pnpm test:member-announcement-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified member-scoped announcement pages across four temporary members: all-member targeting, selected-ministry targeting, active ministry/assignment requirements, excluded inactive ministry targets, full counts, offset page boundaries, stable ordering and unchanged legacy list API behavior.
- Result: PASS. Cleanup PASS: all 45 announcements, 25 target links, three ministries, three assignments, four member records and four temporary auth users were removed and verified absent.
- Direct fixture inserts bypassed announcement publication workflows, so no notifications or audit events were generated. Local database only.

### P2.3 ministry activity history pagination database verification (2026-12-27)
- Added `pnpm test:ministry-activity-pagination:db`, guarded to the local FPCT database and expected app/migrator roles.
- Verified three-page activity history, full counts, no overlap, deterministic date/time/ID ordering, ministry isolation, page clamping, empty result behavior and summary aggregates using 45 activities in the primary ministry plus five in a second ministry.
- Result: PASS. Cleanup PASS: both temporary ministries and all 50 activity rows were removed and verified absent.
- Direct database fixtures bypassed activity creation workflows, so no notifications, attendance sessions or audit events were generated. Local database only.

### Local church default-language correction (2026-12-27)
- Inspection of the authenticated local admin settings page and `app.church_settings` found persisted `default_locale='en'`, contrary to the approved Swahili default.
- Corrected only `default_locale` to `sw` using the same transactional `updateChurchSettings` repository path as the admin API and the active local super-admin actor. Existing church settings were loaded and passed through unchanged.
- Verification: settings re-read as `sw`; every other editable setting matched its pre-update value; exactly one `church_settings.updated` audit row was added with `default_locale` in its field list; local homepage returned HTTP 200 with `<html lang="sw">` and Swahili content.
- Local database only. No staging/production settings changed.


### P2.3 pastoral care and prayer pagination authenticated browser verification (2026-12-27)
- Added the local-only `pnpm test:pastoral-care-pagination:browser:local` test with strict local database host/database/role guards.
- Authenticated super-admin browser checks passed for the Care workspace, full counts, prayer/case page-two traversal, no overlap, and independent page navigation that preserves the other queue's page. Member-role access to the staff Care workspace was denied.
- The existing local DB integration test passed again for prayer ownership, confidentiality, private response/assignment fields and actor-scoped pastoral case notes.
- Temporary browser fixtures were cleaned and verified absent: two accounts, one member, 45 prayer requests and 25 pastoral cases. No existing care records or hosted environments were changed.
- Contract, DB integration, authenticated browser, TypeScript, targeted ESLint, package JSON and diff checks: PASS. Local-only; no staging/production or deployment activity.
- Evidence: `docs/qa-evidence/P2.3-pastoral-care-browser.md`.


### P2.3 ministry report pagination authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:ministry-report-pagination:browser:local`, with strict loopback/database-name/app-role/migrator-role guards and temporary Better Auth accounts.
- Authenticated super-admin reviewer history and ministry-leader assigned history both passed browser page-one/page-two traversal, full count display, 25-row page boundaries and independent role-specific pagination controls.
- Existing source and PostgreSQL integration tests passed for ordering, page boundaries, no overlap, clamping, page-size bounds, leader assignment scope and cross-ministry isolation.
- Cleanup PASS: both temporary accounts, one member, one ministry, its assignment and all 30 report fixtures were removed and verified absent.
- Evidence: `docs/qa-evidence/P2.3-ministry-report-pagination-browser.md`. Local only; no staging/production, migration, deployment, commit or push.
- Remaining P2.3 work after subsequent browser passes: authenticated browser verification for member-owned histories (service requests, attendance, prayer, events, notifications and announcements), plus responsive/mobile and common page-state acceptance checks. Existing database evidence remains valid and is not being repeated as browser evidence.


### P2.3 visitor directory authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:visitor-pagination:browser:local` with strict local database identity guards and a temporary Better Auth super-admin.
- Authenticated visitor directory search returned 30 synthetic matching rows; browser verified the 25-row first page, filter-preserving Next link, five-row second page and no overlap.
- Cleanup PASS: temporary super-admin and all 30 visitor fixtures were removed and verified absent. Existing visitor records were not changed.
- Evidence: `docs/qa-evidence/P2.3-visitor-pagination-browser.md`. No staging/production, migration, deployment, commit or push.


### P2.3 publishing library pagination authenticated browser verification and navigation fix (2026-12-27)
- Authenticated browser QA found that resource, publication and event pagination links navigated to the general Studio overview rather than retaining their dedicated section routes. Fixed the route targets to `/admin/content/resources`, `/admin/content/articles` and `/admin/content/events`, preserving the independent page parameters.
- Resource and publication browser checks passed with temporary super-admin authentication: 24-item first pages, six remaining synthetic rows on page two, accurate page navigation, no overlap, and preservation of the other library's page parameter.
- Temporary super-admin, 30 private media metadata rows and 30 draft publication rows were removed and verified absent. No file objects were uploaded or deleted.
- Media, publication and event pagination source contracts pass with assertions for their section-specific route targets. Evidence: `docs/qa-evidence/P2.3-publishing-library-pagination-browser.md`.
- Local only; no staging/production, migrations, deployment, commit or push.


### P2.3 attendance session pagination authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:attendance-pagination:browser:local` with strict local database guards and temporary Better Auth super-admin authentication.
- Browser verified the filtered 30-session result, 25-row first page, search-preserving Next link, five-row second page and no overlap.
- Preflight confirmed zero expired open sessions before the page expiry hook ran. All fixtures were closed sessions; no attendance records were created.
- Cleanup PASS: temporary account and all 30 sessions removed and verified absent. Evidence: `docs/qa-evidence/P2.3-attendance-pagination-browser.md`.
- Local only; no staging/production, migration, deployment, commit or push.


### P2.3 ministry directory pagination authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:ministry-directory-pagination:browser:local` with strict local database identity guards and temporary Better Auth super-admin authentication.
- Browser verified 30 matching ministries, 24-card first page, search-preserving Next navigation, six-card second page and no overlap.
- Cleanup PASS: temporary account and all 30 ministry fixtures removed and verified absent. Existing ministries, members and assignments were not changed.
- Evidence: `docs/qa-evidence/P2.3-ministry-directory-pagination-browser.md`. No staging/production, migration, deployment, commit or push.


### P2.3 consolidated verification gate (2026-12-27)
- All 18 pagination source-contract scripts passed, including visitor, media, publication, attendance, member histories, admin events, announcements, campaigns, ministry activity/directory/reports, pastoral care and admin service requests.
- Full `pnpm quality:ci` PASS: source lint, TypeScript, 49 quality checks, production build and static page generation.
- Browser PASS evidence now exists for pastoral care (prior run), ministry reports, visitors, resources, publications, attendance sessions, ministry directory, and independent upcoming/archive events.
- No commit or push. Existing unrelated worktree changes were preserved.


### P2.3 admin event archive and upcoming pagination authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:admin-event-pagination:browser:local` with temporary super-admin authentication and strict local database identity guards.
- Authenticated browser verified upcoming and archive page-one/page-two traversal independently, ten rows per page, no overlap, dedicated `/admin/content/events` route retention, and preservation of the other list's page parameter.
- Cleanup PASS: temporary account and all 60 synthetic event rows removed and verified absent. No registrations or existing events were changed.
- Evidence: `docs/qa-evidence/P2.3-admin-event-pagination-browser.md`. No staging/production, migration, deployment, commit or push.


### P2.3 finance giving and expense pagination authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:finance-pagination:browser:local` with strict loopback/database/app-role/migrator-role guards and a temporary Better Auth super-admin.
- Browser verified independent giving and expense page traversal across 60 synthetic rows per register (25 + 25 + 10), accurate totals, no overlap, and preservation of the other register's page parameter. Both lists remained on `/admin/finance`.
- The test did not perform financial workflow actions. Cleanup PASS: temporary account and all 120 finance fixtures were deleted and verified absent; existing finance data and reference records were unchanged.
- Finance regression: 17 checks PASS; finance period controls: 7 PASS; expense three-person separation checks PASS; authorization suite: 315 assertions PASS.
- Evidence: `docs/qa-evidence/P2.3-finance-pagination-browser.md`. Local only; no staging/production, migration, deployment, commit or push.


### P2.3 ministry activity pagination authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:ministry-activity-pagination:browser:local` with strict local database identity guards and temporary Better Auth super-admin authentication.
- Browser verified ministry activity history across three pages (20 + 20 + 5), all 45 fixtures exactly once, stable full-history summary count and correct ministry route/activityPage navigation.
- Cleanup PASS: temporary account, ministry and all 45 activities deleted and verified absent. No attendance sessions, notifications, assignments or existing ministry data were changed.
- Evidence: `docs/qa-evidence/P2.3-ministry-activity-pagination-browser.md`. No staging/production, migration, deployment, commit or push.


### P2.3 admin service-request queue authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:admin-service-request-pagination:browser:local` with strict local database identity guards and temporary super-admin, ministry-leader, pastor and member sessions.
- Super-admin browser verified full 45-request queue (25 + 20), including pastoral requests, search/filter-preserving navigation and no overlap. Ministry-leader browser verified assigned-only standard queue (25 + 5), excluding unassigned and pastoral-confidential requests. Normal-member browser access to the staff queue was denied.
- Source contract and DB integration passed for filters, assigned scope, pastoral confidentiality, scoped status summaries, stable ordering and page bounds. Cleanup PASS: 45 requests, two member profiles and five temporary users removed and verified absent. No workflow action or member notification was triggered.
- Evidence: `docs/qa-evidence/P2.3-admin-service-request-pagination-browser.md`. Local only; no staging/production, migration, deployment, commit or push.


### P2.3 announcement and email campaign history authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:communication-pagination:browser:local` with strict local database identity guards and temporary Better Auth super-admin authentication.
- Browser verified announcement history across three pages (25 + 25 + 10), including draft, archived and expired entries; email campaign history across two pages (25 + 5); no overlap; and independent page-state preservation between the two lists.
- No publish, send, retry, notification or campaign delivery action was invoked. Cleanup PASS: temporary account, 60 announcements and 30 campaigns removed and verified absent.
- Announcement and campaign source contracts, database integrations, targeted ESLint and TypeScript passed. Evidence: `docs/qa-evidence/P2.3-communication-pagination-browser.md`. No staging/production, migration, deployment, email, commit or push.


### P2.3 member-owned histories authenticated browser verification (2026-12-27)
- Added local-only `pnpm test:member-histories-pagination:browser:local` with strict local database identity guards and one temporary linked member account.
- Browser verified service requests (25 + 25 + 10), attendance (25 + 25 + 10), prayer requests (25 + 20), notifications (all 25 + 25 + 10; unread/read 25 + 5 each), and independent upcoming-event/registration histories (12 + 12 + 6 each).
- Verified staff-note exclusion, cancelled attendance exclusion, unread badge count and independent event page-state preservation. No cancel, create, register, mark-read or other member mutation was invoked.
- Source contracts, database integrations, targeted ESLint and TypeScript passed. Cleanup PASS: temporary account/profile and all 353 synthetic member-owned records/related fixtures deleted and verified absent. Evidence: `docs/qa-evidence/P2.3-member-histories-pagination-browser.md`. No staging/production, migration, deployment, email, commit or push.


### P2.3 member announcement history authenticated browser verification (2026-12-28)
- Added local-only `pnpm test:member-announcement-pagination:browser:local` with strict loopback/database/role guards and a temporary linked Better Auth member.
- Browser verified the member-only `/announcements` route across three pages (20 + 20 + 5): recipient-scoped results, exact page counts, valid route/query links, no overlap and complete 45-record coverage.
- Member-announcement source contract, PostgreSQL integration (all-member/ministry targeting, active assignments, four-member isolation), targeted ESLint, TypeScript and `git diff --check` PASS. Browser cleanup PASS: temporary member/profile and all 45 announcements removed and verified absent. An orphaned fixture set from the earlier interrupted attempt was separately identified and cleaned before the passing rerun.
- Evidence: `docs/qa-evidence/P2.3-member-announcement-pagination-browser.md`. No staging/production, migration, deployment, email, commit or push. P2.3 remains IN PROGRESS pending the remaining cross-workflow responsive/mobile and page-state acceptance gate.
- After all member and admin mobile wrapping fixes, final `pnpm quality:ci` passed: all 49 checks, full source ESLint, TypeScript and optimized Next.js 16.5.2 production build with 56 static pages. `git diff --check` passed. Final local residue query returned zero announcement/member/giving/expense QA fixtures and zero temporary auth users. Staging/production remain untouched.
- Admin responsive browser QA PASS: 32 core admin/submodule/detail routes x 4 widths (320/375/768/1280) = 128 authenticated checks; mobile drawer open/close PASS. Four dynamic detail routes were sourced read-only from the local database. The ministry long-name overflow found during the first pass was corrected and rerun successfully. Evidence: `docs/qa-evidence/P2.3-admin-responsive-browser.md`.


### P2.3 authenticated member mobile pagination acceptance (2026-12-28)
- Extended the member-history and member-announcement authenticated browser suites to verify 320, 375, 768 and 1280 CSS-pixel layouts using the member's own session. Five history routes (requests, attendance, prayer, notifications and events) plus member announcements now pass with no horizontal overflow or card clipping. Existing pagination, ownership and privacy assertions remain active in the same browser runs.
- Browser checks exposed long unbroken synthetic titles/subjects expanding the content beyond narrow viewports. Added safe anywhere-wrapping to member service-request subjects, prayer subjects/body, notification titles, event titles/history titles and announcement titles/body. This also protects legitimate long identifiers or user-entered text.
- Final authenticated browser PASS: all five member-history workflows and member announcements; all original page traversal/no-overlap/page-state assertions passed; cleanup verified every temporary member/profile/fixture removed. Evidence updated in the corresponding P2.3 member-history and member-announcement QA records.

- Dynamic detail-route responsive extension PASS: existing visitor, attendance-session, ministry and event records rendered in authenticated admin context at 320/375/768/1280px. Total admin responsive browser matrix is now 32 routes x 4 widths = 128 checks. The existing finance pagination browser run also passed and its temporary user and 120 finance fixtures were cleaned. Evidence: `docs/qa-evidence/P2.3-admin-responsive-browser.md`.

- Focused page-state consistency audit PASS: admin loading/error boundary semantics are now included in `test:page-states`; ministry report loading is announced accessibly and its empty state is suppressed until loading finishes, preventing a false empty flash. Monthly leadership recipients now announce loading, suppress false empty states after failed requests, clear stale errors on retry and provide an explicit retry action. Engagement analytics now keeps the selected date range synchronized with the currently displayed dataset when a range request fails. `pnpm test:page-states`, targeted ESLint, TypeScript and `git diff --check` PASS. Evidence: `docs/qa-evidence/P2.3-page-state-audit.md`. This does not close the full cross-module page-state audit.

### P2.3 additional page-state consistency fixes (2026-12-28)
- Finance cash reconciliation now announces initial/month-switch loading and exposes a retry action after a failed period fetch. The period switch clears stale values and error state before loading the new month.
- Publishing Studio list-load failures now provide a retry link that preserves the active section and page parameters. Failed event/publication/resource reads no longer render false empty states; overview metrics distinguish unavailable data from true zero counts.
- Media recovery invalidates its previously inspected list after a failed refresh so stale quarantine entries cannot be restored/deleted from an unverified snapshot. Failure messaging now uses alert semantics.
- Expanded scripts/test-page-states.mjs to cover finance-period loading/retry, Publishing Studio retry/empty-state behavior and media-recovery stale-list/error handling. Evidence: docs/qa-evidence/P2.3-page-state-audit.md.
- Focused page-state test, targeted ESLint, TypeScript and git diff --check PASS. Audit remains INCOMPLETE across all member/staff asynchronous workflows and remaining forms/import paths. Local only; no staging/production, migration, deployment, commit or push.

- Additional member-facing mutation-state fix: service-request submit/cancel and notification mark-read/mark-all failures now expose alert semantics, while successful outcomes remain status messages. Added source-contract coverage. No member data was changed.


### P2.3 member mutation announcement follow-up (2026-12-28)
- Notification-preference save failures now announce as assertive alerts; successful saves remain polite status messages. Retrying clears the old error state.
- Event registration/waitlist failures, expired offers and connection failures now announce as alerts. Successful outcomes and already-registered results remain status messages.
- Expanded scripts/test-page-states.mjs source contracts for both components. Focused page-state tests PASS. Targeted ESLint, TypeScript and git diff --check were run; runtime fetch-failure injection and rendered assistive-technology verification remain INCOMPLETE.
- The cross-module member/staff page-state audit remains IN PROGRESS. Local only; no member data, staging/production, migration, deployment, commit or push changed.


### P2.3 prayer and pastoral-care error announcements (2026-12-28)
- Member prayer submission failures now use assertive alert semantics; successful submission remains a polite status message.
- Pastoral-care shared create/update handlers now distinguish errors from successful status messages for prayer, case and discipleship workflows.
- Extended page-state source-contract tests. Focused tests, targeted ESLint, TypeScript and `git diff --check` PASS. Runtime failure injection and assistive-technology browser verification remain INCOMPLETE.


### P2.3 member profile and account-security feedback (2026-12-28)
- Member self-profile save failures now use alert semantics; successful updates remain status messages.
- Account security password validation/change failures, session loading failures and session revocation failures now announce as alerts; successful operations remain status messages.
- Added source-contract assertions. Focused tests passed; targeted ESLint/TypeScript/diff-check verification was started, with final process result pending at time of update. Runtime failure injection remains INCOMPLETE.


### P2.3 authenticated runtime failure injection (2026-12-28)
- Added pnpm run test:member-runtime-failures:browser:local for local browser failure injection in a dedicated QA tab. Authenticated temporary member session used; no production/staging access.
- Deliberately aborted account-security session-list GET, member-profile PATCH and member prayer POST. Each produced a visible role=alert in the rendered page. Session-list GET was observed twice under development Strict Mode; profile PATCH and prayer POST were each intercepted once. Synthetic prayer subject query returned zero rows; temporary member and auth user cleanup verified.
- Browser runtime failure injection PASS for these three member workflows. Remaining admin/staff workflow runtime failures and full assistive-technology verification remain INCOMPLETE.
- Staff communication feedback fix: announcement/email-draft/send mutation failures now render assertive alerts; successful outcomes remain polite status messages. Persisted delivery errors use alert semantics. Source-contract tests, targeted ESLint, TypeScript and diff check PASS. Browser failure-injection and assistive-technology verification for staff/admin workflows remain pending; no email was sent.
- Additional local staff workflow checks: authenticated CSV import E2E PASS with synthetic attendance/content records, audit/duplicate validation and full fixture cleanup verified; campaign delivery policy 7 assertions PASS. Page-state source contracts now cover CSV import errors and staff pastoral-care mutation failures. No campaign was sent. Browser network-failure injection for staff/admin actions remains pending.

### P2.3 full local quality-gate rerun (2026-12-28)
- Re-ran `pnpm quality:ci` after the latest page-state, communication, CSV-import and pastoral-care changes.
- PASS: all 49 quality checks, full `eslint src scripts`, TypeScript typecheck, role/route authorization matrix (315 assertions), migration checksum integrity, and optimized Next.js 16.5.2 production build (56 static pages).
- This validates source contracts and production compilation. It does not substitute for staff/admin browser-level request-failure injection or assistive-technology verification; those remain INCOMPLETE. P2.3 remains IN PROGRESS.
- Local only. No staging/production, migration execution, deployment, commit, push, campaign send or real member workflow mutation.

### P2.3 authenticated staff/admin runtime failure injection (2026-12-28)
- Added `scripts/test-staff-runtime-failures-authenticated-browser.mjs` and package command `pnpm run test:staff-runtime-failures:browser:local`.
- PASS: authenticated local super-admin browser intercepted and replaced four mutation requests with synthetic HTTP 503 responses before they reached the application server. Announcement creation, email campaign draft creation, CSV content-import validation, and pastoral-care prayer-record creation each rendered a visible `role=alert` error.
- CSV validation request was asserted to carry `commit=false`; no import commit was attempted. The campaign send endpoint was not invoked. No real emails or notifications were sent.
- Cleanup PASS: temporary super-admin account was deleted and independently verified absent. The test uses a dedicated CDP tab and removes only its own session cookie. Both DB connections were verified against the approved local database and roles before test setup.
- Runtime failure injection PASS for all four staff/admin flows. This confirms visible alert semantics in the browser; it is not a screen-reader usability test. Manual assistive-technology verification remains INCOMPLETE.
- `pnpm test:page-states`, targeted ESLint for the new harness, `pnpm typecheck` and `git diff --check`: PASS. Full `pnpm quality:ci` previously passed all 49 checks and production build; it has not been rerun after adding this QA harness.
- Local only. No staging/production, migrations, deployment, commit, push or campaign delivery.

### P2.3 post-harness full local quality-gate verification (2026-12-28)
- Re-ran `pnpm quality:ci` after adding the authenticated staff/admin runtime failure-injection harness. PASS: all 49 registered quality checks, full `eslint src scripts`, TypeScript typecheck, 315 role/route authorization assertions, migration checksum integrity, and optimized Next.js 16.5.2 production build with 56/56 static pages generated. Process exited 0.
- The staff/admin runtime harness is an explicit separate browser command, not one of the 49 quality-gate checks; its four authenticated HTTP 503 failure scenarios were independently executed and passed. The full source lint includes the new harness.
- `git diff --check`: PASS. Existing CRLF conversion warnings are informational; no whitespace errors were reported.
- P2.3 remains IN PROGRESS solely for manual assistive-technology verification of the asynchronous status/error announcements. DOM role/live-region semantics, source contracts and browser-visible failure feedback are verified, but no screen-reader session has been performed. Do not treat this as screen-reader certification.
- Local-only verification. No staging/production access, migration execution, deployment, commit, push, campaign send or real member mutation.


## Local operational-alert migration completion - 2026-12-30

- Read-only migration status initially reported 48 applied and two pending migrations (0049 and 0050). Live catalog inspection confirmed that both migrations' target columns, partial delivery-claim index, and provider-message-ID check constraint already existed in the local database; the ledger was stale.
- Created a fresh full custom-format backup of `fpct_ararat_city_church_local` before reconciliation. Archive: `../_fpct-archive/database/local-pre-0049-0050-20261230/fpct_ararat_city_church_local.dump`; SHA-256: `99666A41B22BA98523BE8B5AAE8CF634547AA31BEFCDC8F1E51327446673BA79`; 529 restore-catalog entries.
- Restored the backup into an isolated PostgreSQL 18.6 database. Restore exited 0; catalog verification found 42 application tables and confirmed both migration columns. The temporary restore database was dropped and the isolated cluster stopped after verification.
- Applied the idempotent 0049 and 0050 migrations to the local database only. The migration runner reported both applied, synchronized runtime grants, and completed successfully. Read-only status now reports **50 applied, 0 pending**. The previously approved 0048 catalog-attestation value was supplied only to the process environment and removed afterward; no approval value was persisted.
- PASS: operational-alert domain, dispatcher, DB integration, UI contract, cron-lock, cron-config, cron-idempotency, cron-observability and cron-auth tests (eight operational/cron suites plus UI contract).
- PASS: authenticated local browser workflow: super-admin incident resolution, member-role HTTP 403, audit persistence and resolved-filter visibility. Temporary users, sessions, incident, audit record, browser cookie and target were cleaned up.
- No staging or production database/migration changes, no Vercel changes, no email delivery, no deployment, commit or push. The local app and temporary browser/restore services were stopped.
