# Operations workspace standards

## Interaction model

- One page owns one job. Member import, giving import and expense import are separate routes.
- Put frequent actions on the relevant module page and dashboard quick access. Do not make staff navigate through a generic settings maze.
- Each page has one primary action. Secondary actions stay visually quiet.
- Show only the decision needed at the current step. Use a short summary first and reveal detailed rows, validation errors or history only when useful.
- Keep public, member and admin interfaces visually consistent with the FPCT workspace design system.
- Keep all staff-facing labels and status messages bilingual (Swahili and English). Never mix the two languages in one content block.

## CSV import contract

Every import workflow must:
1. Provide a downloadable, header-only CSV template.
2. Limit file size and row count, and parse quoted CSV cells safely.
3. Validate every row server-side, including date, amount, enum, reference and permission checks.
4. Detect duplicate keys within the file and against existing records.
5. Return original CSV row numbers with actionable errors.
6. Show a preview and require explicit confirmation.
7. Commit the whole batch in one database transaction or commit nothing.
8. Never overwrite existing member or finance records.
9. Write per-record and batch audit events without copying unnecessary personal information into metadata.

### Current finance import safeguards

- Giving imports require a unique external reference and enter the ledger as `recorded`. They are included in recorded giving totals immediately.
- Expense imports require an external reference and enter `submitted`.
- Giving imports do not create a verification task or mark a record verified. Expense imports never approve or pay an expense.
- Expense maker-checker rules remain in force: a different authorized person must approve an expense, and a separate authorized person must pay it. Giving has no verification workflow.
- Cash giving imports respect closed finance periods.
- Preview never writes. Commit is all-or-nothing. Duplicate external references are rejected, and imported rows plus batch actions are audited.

## Account invitation and email-link contract

- Configure `FPCT_PUBLIC_APP_URL` separately for each environment. It must be the publicly reachable HTTPS origin that serves that environment's login and reset-password pages.
- Never generate account links from localhost, private-network addresses or protected `*.vercel.app` preview aliases. A link must open for the recipient without an administrator's Vercel session.
- Invitation creates or reuses a `member` portal account but does not mark the email verified. The one-time password-setup token proves mailbox access; successful redemption sets the password and verifies the email.
- If the public origin or email transport is unavailable, fail before creating or linking an account. If delivery fails after linking, retain the link and audit failure so an administrator can safely resend.
- Do not test a real invitation by invoking a valid-token cron or bulk send. Verify one synthetic recipient, redeem the token, confirm verified state and member role, then test sign-in and account linking.

## Export contract

- Exports are permission-checked at the server, not just hidden in the UI.
- Apply explicit date or status filters, quote CSV cells, include UTF-8 BOM for spreadsheet compatibility, and audit the export.
- Never silently truncate. Return a clear error when a safety row limit is exceeded.
- Export only fields required for the operational report. Avoid pastoral notes and unnecessary personal details.

## Engagement analytics

- Track public page views, internal link clicks, media views and downloads.
- Use a random first-party visitor token, hash it server-side, and never collect IP addresses, user agents, query strings or form contents.
- Keep analytics visible only to staff with report access.
- Retain raw events for 180 days, then delete them through a scheduled retention job.

## Automation contract

- Every scheduled endpoint must use the shared strong CRON_SECRET authorization check.
- Record each run with start time, status, completion time and aggregate result.
- Make daily notifications idempotent so repeated cron execution does not spam staff.
- Do not automate financial approval or payment.
- Expose run status and related workspace links to authorized administrators; never expose cron secrets or manual trigger controls to ordinary staff.

## Import coverage roadmap

Current first release: members, visitors, ministry records, ministry member assignments scoped to one ministry, attendance per session, events and publications, giving and expenses. Media files continue to use the existing upload workflow; media metadata can be exported separately.

Existing report exports cover membership, attendance, visitors, ministries and finance summaries; dedicated exports cover member directories, giving/expense ledgers, engagement, events, publications and media metadata.

Before adding another import, define its identity key, duplicate policy, transaction boundary, role permissions, audit metadata and rollback behavior. Ministry member assignments are already supported and covered by the authenticated local import test. Do not treat event registrations or visitor follow-up history as ordinary bulk-import datasets: registrations must pass event availability, capacity and duplicate checks, while follow-up entries must represent real contact attempts and respect recorded consent. Historical migration of either dataset would need verified source provenance and a dedicated, audited migration path. Finance opening balances do not need a CSV importer: the first reconciliation period accepts an opening cash balance, later periods carry forward the previous independently closed balance, and period-control tests verify the lock and snapshot rules. Content publishing imports default to drafts and must never bypass publication permissions.

## Local authenticated import tests

- `pnpm run test:imports:e2e` covers attendance and content imports through authenticated local HTTP sessions and verifies the resulting PostgreSQL rows, audit events, draft defaults, duplicate rejection and cleanup.
- `pnpm run test:finance:imports:e2e` covers giving and expense imports through authenticated local HTTP sessions. It verifies that giving is saved as `recorded`, expenses remain `submitted` with no approver or payer, preview is read-only, duplicates are rejected, audit events exist and temporary test data is removed.
- `pnpm run test:directory:imports:e2e` covers member, ministry, ministry-assignment and visitor imports through one authenticated local session. It verifies generated member numbers, unique ministry leadership, assignment roles, visitor consent, audit records, duplicate rejection and cleanup.
- `pnpm run test:event-visitor:workflows:e2e` covers public event registration, authenticated roster/status management, duplicate and invalid-transition rejection, visitor consent-gated follow-ups, history, due queue and audit trail.
- These tests use only the guarded local database configuration. They do not test staging or production, and they do not automate the browser file picker.
