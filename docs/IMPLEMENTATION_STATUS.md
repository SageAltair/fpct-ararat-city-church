# FPCT Ararat City Church: implementation status

Last source inventory: 2026-12-21
Branch inspected: `chore/phase-00-preservation`

## How to read this register

This is a source-code inventory, not a declaration that every workflow is production-ready. **Implemented** means there is a corresponding route/module/UI or database capability in the repository. **Verification outstanding** means the complete user journey has not been re-proven against the current deployed application in this inventory. A feature is not release-ready merely because its files exist or its static tests pass.

## Current repository baseline

- Next.js App Router application with Better Auth and PostgreSQL (`pg`).
- 34 numbered application SQL migration files in `database/migrations/` and four historical staging-only SQL records in `database/staging-migrations/`.
- Server-side Supabase Storage adapter with separate public-media and private-document buckets. The staging bucket integration was previously verified; see `STAGING_RECONCILIATION.md` for the dated evidence and its scope.
- English and Kiswahili support is implemented across public, admin and member-facing areas. Complete route-by-route translation verification must be treated separately from the existence of translation helpers.
- Local and staging configuration files are separate and ignored by Git. Production remains outside this implementation activity.
- Last verified source baseline before this reconciliation batch: ea49160 on chore/phase-00-preservation.

## Feature inventory

| Area | Repository evidence | Status | Remaining release evidence / work |
|---|---|---|---|
| Public website | Home, about, church-life, announcements, events, ministries, resources routes | Implemented | Current production-like visual, responsive, accessibility, SEO and bilingual content review |
| Authentication | Better Auth routes, login, registration, reset-password pages, member claim/password/session APIs | Implemented | Current hosted staging sign-in, verification, recovery and session lifecycle pass |
| Admin dashboard | `/admin` and role-aware dashboard client | Implemented | Confirm all role-specific summaries and links against current staging data |
| Member management | Member list/create/detail, profile editing, account invite/link, role manager, repository and validation | Implemented | Complete admin-to-member portal lifecycle and duplicate/data-integrity review |
| Member portal | Dashboard, attendance, discipleship, events, ministries, notifications, prayer, profile and requests | Implemented | End-to-end verification of each action and visibility boundary |
| Attendance | Session creation/detail, check-in, QR, close session, reports, self-check-in APIs | Implemented | Complete event-day workflow, exports and duplicate check-in behavior |
| Visitors | Registration, list/detail, follow-up, consent and conversion APIs/UI | Implemented | Verify full visitor-to-member lifecycle and consent handling |
| Ministries | Ministry list/create/detail, activities, assignments, attendance and reports | Implemented | Verify leader permissions and complete activity/attendance/report workflow |
| Events | Public/admin/member registration, roster, waitlist, confirmation and cron promotion | Implemented | Verify current hosted delivery/cron behavior and cancellation notifications; notification coverage remains a product gap to confirm |
| Pastoral care | Prayer requests, care cases/notes, discipleship paths/enrollments/check-ins | Implemented | Verify sensitive record access with real role sessions and complete pastoral workflows |
| Finance | Giving, verification/rejection/reversal, expenses, receipt handling, period controls, finance audit | Implemented | Authenticated staging receipt upload/download and complete finance approval/reconciliation journey |
| Content and publishing | Admin content workspace, event/sermon/media forms, edit/report/visibility controls | Implemented | Re-test publishing lifecycle and public rendering after current code changes |
| Communication | Announcements, ministry targeting, email campaign drafts/sending, preferences and analytics | Implemented | Verify actual delivery, retry, consent, unsubscribe/preference behavior and failure reporting in staging |
| Reports | General/monthly and ministry reporting, recipients and delivery scheduling | Implemented | Verify generated report accuracy and actual scheduled delivery in staging |
| Church settings | Settings page/form and public settings API | Implemented | Verify every editable setting affects public/admin behavior and both locales |
| Audit | Admin audit view and module audit events | Implemented | Confirm coverage and privacy-safe metadata for all sensitive operations |
| Infrastructure and release | Migration runner, staging configuration, storage adapter, backup/reconciliation documentation and release QA script | Partially verified | Current staging migration parity, hosted deployment configuration, backup/restore drill and full operational monitoring |

## Known repository/documentation issues found in this inventory

1. `README.md` described PostgreSQL, authentication and testing as planned. That is obsolete and has been corrected to reflect the current implementation.
2. `docs/architecture/ARCHITECTURE.md` described local filesystem media and Cloudflare R2 as the current/intended storage path. The application now uses Supabase Storage; the architecture document has been corrected.
3. `src/modules/contact/` and `src/modules/website/` are empty directories, not implemented modules. They must not be counted as delivered functionality.
4. Several admin route files are intentionally thin route wrappers. Their real implementation lives in imported presentation workspaces and repositories; file length alone is not a measure of completion.
5. Some historical sections in `docs/operations/STAGING_RECONCILIATION.md` describe earlier states. Read the dated superseding sections in sequence; do not treat the first section as current.

## Release blockers / evidence still required

- A current, approved staging deployment must be tied to the intended Git commit and correct staging-only database/storage configuration. The connected Vercel deployment lookup returned 403, so the deployed commit remains unverified. This inventory did not deploy anything.
- Staging migration reconciliation is blocked by confirmed schema drift: the Supabase management ledger contains application migrations `0001`–`0020`, `0028`, `0033` and `0034`, plus four staging-specific records, but omits `0022`–`0027` and `0029`–`0032`. Live inspection confirms missing objects and two stale constraints. A staging-specific reconciliation, recoverable backup and deployed-commit check are required before any DDL.
- Complete authenticated browser workflows must be verified against that current staging build, rather than inferred from old route smoke tests or source assertions.
- Actual email delivery, cron execution, finance receipt upload/download, event waitlist notifications and report delivery need current staging evidence.
- Database backup and restore need a recent, documented restore drill. The connected Supabase tools cannot list/download backups; inspect the staging project at Dashboard -> Database -> Backups. A schema-only snapshot is not a data backup, and a backup file existing is not equivalent to a successful restore.
- Public website needs a final visual/responsive/accessibility/SEO pass.
- Production environment configuration, domain, deployment permissions, production database and storage readiness must be reviewed only after staging is approved. No production changes are authorized by this register.

## Execution order

1. Resolve staging deployment/configuration access without changing production.
2. Reconcile staging migration ledger against the current repository and verify the deployed commit.
3. Run one coordinated authenticated staging workflow covering member lifecycle, visitor conversion, attendance, ministries, events/waitlist, care, finance, content, communication and reports. Reuse one session and synthetic fixtures; clean them up.
4. Fix confirmed workflow failures, not speculative edge cases. Keep targeted checks close to each fix.
5. Complete infrastructure restore/delivery checks and public website review.
6. Produce a final release decision with explicit PASS / FAIL / BLOCKED / INCOMPLETE evidence.

## Verification boundary

This register was created from repository routes, module directories, migration filenames, package scripts and existing dated operational notes. It does not claim that all features were freshly tested, that the current code is deployed to staging, or that production is ready.

- A staging-only reconciliation candidate is prepared in database/staging-migrations/20261221_fpct_staging_schema_reconciliation.sql. It skips local-only migration 0021, repairs two stale constraints, and creates RLS policies/grants for fpct_staging_runtime on new tables. It passed two atomic executions against an isolated local PostgreSQL clone reconstructed from the staging schema-only snapshot, including idempotency and finance-trigger behavior checks. It has not been applied to staging. A complete recoverable backup/PITR point and deployed-commit verification remain hard prerequisites.
