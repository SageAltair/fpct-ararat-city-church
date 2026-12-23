# FPCT Ararat City Church: synthetic test-data package

Generated locally from the project's checked-in CSV templates, import route validators, application validation types, and database migration constraints. All records are synthetic. The generator itself does not connect to PostgreSQL. Some fixtures were separately imported into the local development database; see the dated Local import audit below. Staging was later checked read-only; production was not accessed or modified.

## Safety and scope

- **Test fixtures only.** Do not publish, email, treat as real church records, or use as actual accounting evidence.
- Email addresses use the reserved `.example.test` domain. Phone numbers use deliberately non-routable `+255 000 ...` values accepted by the application's format validator, not real subscriber numbers.
- No credentials, auth tokens, real member details, or database records are included.
- All publishable content is marked `draft`; the event/publication importer supports draft records without requiring publish permission.
- Package generation itself modified only this test-data directory; later source changes are separate working-tree changes.
- The generator performed no database writes. Test imports were performed against the local development database only. Staging was inspected read-only and contains no test imports; production was not accessed or modified.

## Package totals

- 23 dataset/reference CSVs validated by the generator.
- 1,638 data rows across those 23 CSVs.
- 8 direct-import files, each containing at least 100 rows.
- UTF-8 with BOM on every CSV.
- `manifest.csv` and `validation-report.csv` describe the generated dataset files. `validation-report.json` contains the machine-readable validation summary.

## Direct-import files

| File | Rows | Import endpoint / constraint |
|---|---:|---|
| `members/members.csv` | 120 | Members CSV import. Exact header copied from `public/templates/members-import-template.csv`; member fields checked against `validateMemberInput`. |
| `ministries/ministries.csv` | 100 | Ministries CSV import. Exact template header; valid ministry types and active/inactive status. Names are QA-prefixed to reduce accidental collisions. |
| `ministries/assignments-one-ministry.csv` | 120 | Ministry assignment import. Import this file into **one selected active ministry**. The endpoint is scoped by ministry ID. Emails resolve to the synthetic members in `members/members.csv`; exactly one leader is included. |
| `visitors/visitors.csv` | 120 | Visitors CSV import. Valid source/locale values, contact field, boolean values, and dates. |
| `attendance/attendance-one-session.csv` | 120 | Attendance import. Import into **one existing open attendance session**. This file uses `attendee_name` guest records, so it does not depend on generated member/visitor numbers. |
| `content/published-content.csv` | 280 | Unified content importer: 120 events + 160 single-language publications (80 Kiswahili + 80 English). Bilingual fixtures are represented as separate language records to match migration 0014. All remain drafts. |
| `finance/import/giving-valid.csv` | 120 | Giving import. Exact finance template; valid seeded fund codes, payment methods, positive amounts, dates, unique external references. |
| `finance/import/expenses-valid.csv` | 120 | Expense import. Exact finance template; valid seeded category codes, payment methods, positive amounts, dates, unique external references. |

### Import order and dependencies

1. Import `members/members.csv` first.
2. Import `ministries/ministries.csv`.
3. Create/select one active ministry, then import `ministries/assignments-one-ministry.csv` into that ministry. The assignment endpoint requires a ministry ID and active members.
4. Import `visitors/visitors.csv`.
5. Create/select an open attendance session, then import `attendance/attendance-one-session.csv` into that session. Attendance import requires a session ID.
6. Import `content/published-content.csv`.
7. Import the two valid finance files only after confirming the local finance reference rows are active.

Each import endpoint accepts a maximum of 500 rows and uses a preview (`commit=false`) before commit. Preview first. These files contain synthetic records that will become persistent records if committed. Do not import them into a database containing live church data unless that is explicitly intended and backed up.

## Local import audit (updated 2026-12-24)

Database audit against `fpct_ararat_city_church_local` on `127.0.0.1:5432`, loaded from the local `.env.local`. The package imports were committed in separate local batches. The 520-row content/assignment/attendance batch comprised 120 assignments, 120 attendance check-ins, 120 events and 160 publications. The other direct-import datasets were imported separately. Focused authenticated local HTTP tests subsequently passed for attendance and content (2 attendance rows, 1 event, 2 publications) and giving/expenses (1 row each), including preview-without-write, commit, audit, duplicate rejection and cleanup. Those focused tests do not claim the entire package was re-imported through the browser in one run. This is not the staging or production database.

| Domain | Records found | Current behavior |
|---|---:|---|
| Members | 123 total | 120 active synthetic members plus 3 existing local records. |
| Ministries | 100 | Synthetic QA ministries: 90 active and 10 inactive. |
| Ministry assignments | 124 total | 120 imported into active QA Test Ministry 001: 1 leader, 1 assistant leader, 1 secretary, 1 treasurer and 116 members; plus 4 existing local assignments. All 120 imported assignments resolve to active members. |
| Ministry activities | 0 | Reference-only fixture; there is no direct CSV import endpoint. |
| Visitors | 120 | All currently `new`; 60 explicitly have contact consent and 60 do not. Re-import is blocked because all 120 active emails already exist. |
| Giving | 120 | All 120 synthetic contributions are now `recorded`, total TZS 30,381,940. The former pending/verified statuses were normalized only for these QA fixtures. |
| Expenses | 120 | All `submitted`, total TZS 30,851,940. None has been approved or paid. |
| Attendance | 120 | Imported as 120 guest check-ins into open session `ACC-A-000010`, `CSV Import Verification - QA`, dated 2027-01-03. All use `check_in_method='import'`. |
| Content | 280 imported | 120 imported events and 160 publications (80 `sw`, 80 `en`) remain `draft`. The database has 123 events and 177 publications in total, including 3 other events and 17 other publications already present. No imported publication or event was made public. |

### Important finance behavior

- The giving-verification workflow and its API/UI actions have been removed. New giving entries and new giving imports are recorded immediately as `recorded`.
- On 2026-12-24, all 120 synthetic QA giving rows were normalized to `recorded`; no non-QA giving rows were touched. A pre-change CSV status snapshot was saved outside tracked project files, and a `giving.import_status_normalized` audit event was appended. Reports now include legacy pending rows as recorded for compatibility. There is no giving verification action or permission.
- Expense approval is a separate control and remains active. The 120 imported expenses are `submitted`, not paid, and are excluded from paid-expense totals. A finance officer or super-admin can approve them, but the submitter cannot approve their own expense; payment is a separate action by another authorized person.
- Do not treat these QA amounts as real church accounts or reconcile them as real money. The only finance data changed in this review was the status of the 120 synthetic QA giving fixtures in the local development database. Expense fixtures remain submitted; staging and production finance data were not changed.

### Attendance import access

The CSV importer is session-scoped. The **Import CSV** entry on Attendance opens a list of open sessions. The synthetic test import created `CSV Import Verification - QA` (`ACC-A-000010`) for 2027-01-03 and loaded 120 guest check-ins into it. The authenticated local HTTP E2E test also confirmed the session import page, CSV template, preview, commit, duplicate rejection and cleanup. For a real service, create/select the correct open session before importing; do not reuse the QA session.

## Finance validation fixtures

- `finance/validation/giving-invalid.csv`: invalid fund code, amount, payment method, calendar date, missing/overlong external reference.
- `finance/validation/expenses-invalid.csv`: invalid category code, title, amount, payment method, date, and external reference.
- `finance/validation/giving-duplicate-reference.csv`: duplicate reference within the file.
- `finance/validation/expenses-duplicate-reference.csv`: duplicate reference within the file.

These files are deliberately invalid and small. Never commit them. The finance API validators require an external reference and reject duplicate references; giving additionally requires a supported payment method. Both import APIs accept up to 500 rows.

## Finance reference values

Values are taken from `database/migrations/0009_giving_expenses_finance.sql` and the finance import route validators:

- Funds: `GENERAL`, `TITHES`, `OFFERINGS`, `MISSIONS`, `BUILDING`, `BENEVOLENCE`.
- Expense categories: `UTILITIES`, `MINISTRY`, `FACILITIES`, `TRANSPORT`, `ADMIN`, `BENEVOLENCE`, `EQUIPMENT`, `EVENTS`, `OTHER`.
- Payment methods: `cash`, `bank_transfer`, `mobile_money`, `cheque`, `other`.

See `reference/funds.csv`, `reference/expense-categories.csv`, and `reference/payment-methods.csv`. These are reference lists, not import files.

## Export comparison

- `finance/expected-exports/expected-giving-by-fund.csv`
- `finance/expected-exports/expected-expenses-by-category.csv`
- `finance/expected-exports/expected-finance-totals.csv`

Expected counts and TZS totals are calculated from the valid synthetic finance import files, using integer minor-unit arithmetic. These are comparison targets, not exported application data. To compare actual exports, import the valid data into a disposable local test database, export the same date range, and compare the aggregate values.

## Reference-only fixtures (not directly importable)

These represent application domains with database schemas but no corresponding CSV import endpoint in the inspected code:

- `reference-only/announcements-fixture.csv` (120): based on announcement columns in migration `0010_communication_analytics.sql`.
- `reference-only/prayer-requests-fixture.csv` (120): based on prayer request fields in migration `0007_pastoral_prayer_discipleship.sql`. `member_email` is a fixture join key, not a database column; resolve it to a member UUID before any controlled database fixture loading.
- `reference-only/service-requests-fixture.csv` (120): based on migration `0013_member_service_requests.sql`. `member_email` is a fixture join key, not a database column; resolve it to a member UUID before any controlled database fixture loading.
- `reference-only/ministry-activities-fixture.csv` (120): based on ministry activity fields in migration `0006_ministry_management.sql`. `ministry_name` is a fixture join key, not a database column; resolve it to a ministry UUID before any controlled database fixture loading.
- `reference/church-settings-fixture.csv` (1): selected church settings fields based on migration `0019_phase03_integrity.sql`; a reference snapshot only, not a complete settings import.

## Validation

Run from the project root:

```powershell
python test-data\fpct-comprehensive\generate_fpct_test_data.py
```

The generator reads the project's current templates and regenerates the files deterministically. It checks template header equality for all direct-import CSVs, UTF-8 BOM, row widths, minimum row counts, member email uniqueness, assignment email joins and role constraints, finance codes/methods/amounts/date formats/reference uniqueness, and writes:

- `manifest.csv`
- `validation-report.csv`
- `validation-report.json`

The generator is local file generation only. It does not connect to PostgreSQL, call application endpoints, or import records.

## Authenticated import regression tests

Run from the project root:

```powershell
pnpm run test:visitors:import
pnpm run test:imports:e2e
pnpm run test:finance:imports:e2e
pnpm run test:directory:imports:e2e
```

The visitor test validates all 120 visitor fixture rows against the parser and domain validator, checks consent defaults and malformed input handling, asserts route permissions and atomicity, and confirms that the local database already contains all 120 active fixture emails.

The authenticated import test creates a temporary local super-admin through Better Auth, signs in through the real local HTTP endpoint, parses the actual attendance/content CSV templates with the application CSV parser, and submits the resulting rows to the real authenticated import APIs. It verifies preview does not write, commit creates 2 attendance check-ins + 1 draft event + 2 draft publications, audit entries are recorded, and duplicate re-imports are rejected. It checks the committed rows directly in the local PostgreSQL database, then removes its temporary account, test records and audit entries using the local-only migration connection. Both database URLs are guarded against non-local hosts and non-local database names. It does not automate the browser's file-picker interaction.

The authenticated finance import test exercises both giving and expense CSV endpoints through a real local super-admin HTTP session. It confirms preview is read-only, giving imports are saved as recorded, expenses remain submitted with no approver or payer, duplicate references are rejected, audit events are present, and all temporary test data and the temporary account are removed. Run it with `pnpm run test:finance:imports:e2e`.

The authenticated directory import test exercises member, ministry, ministry-assignment and visitor CSV import pages, templates and APIs through one local super-admin session. It verifies preview without writes, commits two synthetic rows per domain, checks generated member numbers, ministry types/status, assignment leader/member roles and the one-active-leader constraint, visitor locale/first-visit/contact-consent values, audit records and duplicate rejection. All temporary users, members, visitors, ministries, assignments and audit records are removed. Run it with `pnpm run test:directory:imports:e2e`.

## Known limits

- CSV importability is established only for the eight direct-import files above. Reference-only files must not be uploaded to import screens.
- Assignment and attendance files are scoped to a specific ministry/session selected in the application.
- The 100 QA ministries are deliberately synthetic load fixtures, not a recommended real ministry structure.
- The generated phone values pass the application's syntax validation but are intentionally not usable phone numbers.
- The authenticated test covers real HTTP authentication, permissions, CSV parsing/mapping, API preview/commit, database writes, audit records and duplicate rejection. It does not automate the browser's file-picker interaction or click the import controls.
- No staging or production database, account or deployment is touched by these local tests.
