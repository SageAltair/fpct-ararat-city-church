# Read-only migration reconciliation: 0024 and 0037

Date: 2026-12-24
Environment: local FPCT PostgreSQL only
Repository branch: `staging/task-16-role-scope-audit`
Scope: read-only catalog inspection and Git/source comparison. No database or migration-ledger writes.

## Executive result

**INCOMPLETE / MIGRATION EXECUTION BLOCKED.** The local database contains the principal schema objects and constraints defined by the current checked-in versions of migrations 0024 and 0037. However, the checksums recorded when those migrations were applied do not match the checked-in SQL. The available Git history contains only the current versions, and those versions hash to the same values as the working files, not to the database ledger values.

The catalog evidence supports that the migrations' main effects exist. It does not prove that the original applied SQL was byte-for-byte identical or that every historical side effect is represented. Do not edit ledger checksums, baseline the database, or run pending migrations on this evidence alone.

## Checksum evidence

| Migration | Ledger checksum | Current SQL checksum | Result |
|---|---|---|---|
| 0024_financial_period_controls.sql | `b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd` | `d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46` | MISMATCH |
| 0037_engagement_analytics.sql | `d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47` | `6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7` | MISMATCH |

- The current files hash identically to the versions in the only tracked commits found for each path: 0024 in `bffe0ae1d579fbe31ed91c125b1bdd96621f65ee`; 0037 in `7bf2e62261c22254e03a2c20bccef7745f50f1ac`.
- The checked-in history therefore does not contain the SQL matching either recorded ledger checksum.
- The migration runner's read-only status command still stops at 0024. The direct ledger query independently confirmed that 0037 is also mismatched.
- Prior searches of local backup folders, tracked Git history and 44 unreachable Git blobs found no SQL copy matching either ledger checksum.

## Local catalog findings

### 0024: financial period controls

**Present**
- `app.finance_period_closings` table, owned by `fpct_local_migrator`.
- All 13 declared columns, including preparer/reviewer identity and timestamps.
- Primary key, month-start check, non-negative amount checks, expected-cash and variance arithmetic checks, notes length check, status check, and prepared/closed reviewer-state check.
- Both user foreign keys use `ON DELETE RESTRICT`.
- `finance_period_closings_status_idx`.
- `app.guard_closed_finance_period()` and `app.guard_finance_period_closing()` functions; inspected definitions match the current migration's function bodies.
- Triggers on giving records, expenses and period closings; trigger targets and operations match the current migration.
- RLS enabled on `finance_period_closings`, with `fpct_server_runtime_access` for `fpct_local_app`.

**Conclusion:** The main table, integrity constraints, functions, triggers, index and RLS policy described by the current 0024 SQL are present. Exact historical SQL equivalence remains unproven.

### 0037: engagement analytics

**Present**
- `app.web_engagement_events` table and owned sequence.
- All six declared columns and expected data types/defaults.
- Event type, page path, target path and 64-character lowercase visitor hash constraints.
- All four expected indexes, including the primary key index.
- Expected table comment describing anonymous, hashed first-party analytics.
- Runtime sequence USAGE grant.

**Privilege discrepancy**
- The local runtime role currently has SELECT, INSERT, DELETE **and UPDATE** on `app.web_engagement_events`.
- The current intended grant/revoke synchronization includes revoking UPDATE from this append-only analytics table. The later append-only privilege migration 0041 is not applied to the normal local database because the migration chain is blocked.
- This is a real catalog privilege difference requiring a forward-only privilege reconciliation after the migration chain is safely restored. It is not evidence that the 0037 table itself is missing.

**Conclusion:** The table structure, constraints, indexes and comment from current 0037 SQL are present. The runtime UPDATE grant is an additional privilege discrepancy and must be removed by the intended forward migration, not by ad-hoc edits during this investigation.

## Safest next action

1. Preserve the two recorded ledger checksums as immutable evidence.
2. Obtain a verified pre-change database backup or migration artifact from the environment that originally applied 0024 and 0037. If no original SQL can be recovered, obtain an independently reviewed schema-and-history reconciliation decision.
3. Compare the recovered SQL against the current catalog and document every DDL effect, including grants, default privileges, triggers, policies and functions.
4. If exact historical SQL remains unavailable, design a reviewed forward-only reconciliation migration that asserts current object definitions and repairs only confirmed drift. Do not rewrite old migration files or ledger rows.
5. Only after that review, rerun read-only migration status. Then apply pending migrations to an isolated local restore first, verify grants and application workflows, and only later consider staging with a fresh verified backup/restore gate.

## Explicit non-actions

- No migration was applied.
- No ledger checksum or migration record was changed.
- No schema, role, grant, row, sequence, trigger, function or policy was modified.
- No staging, Vercel, storage or production resource was accessed or changed.
- No attempt was made to bypass the migrator's checksum guard.

## Verification status

- **PASS:** read-only ledger inspection; current-vs-ledger checksum comparison; tracked Git history comparison; local catalog inspection for both migrations.
- **FAIL:** migration status gate, because 0024 and 0037 checksums differ.
- **INCOMPLETE:** original applied SQL recovery and complete historical equivalence proof.
- **BLOCKED:** applying migration 0042 or any later migration to the normal local database; staging verification remains blocked.


## Additional verified backup evidence - 2026-12-24

A second recovery pass inspected the actual local PostgreSQL custom-format backup files under `backups/`. Ten dumps were found. Each passed archive TOC listing and schema-only extraction using PostgreSQL 18.6 `pg_restore`.

### 0024 original ledger evidence recovered

The following independent backups contain the same migration-ledger row for 0024:

- `backups/local-ministry-attendance/fpct-local-before-ministry-attendance-20261218-223735.dump`
- `backups/local-ministry-reports/fpct-local-before-ministry-reports-20261218-225916.dump`
- `backups/local-ministry-announcements/fpct-local-before-ministry-announcements-20261219.dump`
- `backups/local-notification-preferences/fpct-local-before-notification-preferences-20261219.dump`
- `backups/local-notification-delivery/fpct-local-before-notification-delivery-20261219-110557.dump`
- `backups/local-church-updates/fpct-local-before-church-updates-20261219-111036.dump`
- `backups/local-prayer-followup/fpct-local-before-prayer-followup-20261219.dump`
- `backups/local-member-corrections/fpct-local-before-member-corrections-20261219-113622.dump`

All contain:
- Name: `0024_financial_period_controls.sql`
- Applied checksum: `b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd`
- Applied at: `2026-12-18 21:29:33.647893+03`
- Execution: 207 ms
- Applied by: `fpct_local_migrator`

The earlier 18 December finance-controls backup predates 0024 and contains ledger rows only through 0023. The 0024 row appears in the next backup taken after its recorded application. This independently corroborates the application timestamp and checksum.

### 0037 backup limitation

The 24 December giving-normalization dump (`fpct-local-before-giving-normalization-20261224.dump`, 221,480 bytes, SHA-256 `DBE619CACE39B87F9C42C3C0C5C77DE8184D9425D0AACCBEB6440ACBA8F7190B`) has a readable TOC and passes schema-only extraction. Its TOC includes `app.web_engagement_events`, its sequence, indexes and related schema objects. However, extracting its `app.schema_migrations` data entry fails with `pg_restore: could not read from input file: end of file`; therefore it cannot independently corroborate the 0037 ledger row. The live local ledger query remains the source for the 0037 applied checksum.

### Recovery conclusion

- **0024 checksum and application timestamp:** recovered from eight independently named backups.
- **0024 original SQL text:** NOT recovered. The file's first tracked Git version was committed after the recorded application time, and its hash differs from the recovered ledger checksum.
- **0037 checksum:** confirmed by the live local migration ledger; the 24 December dump confirms related schema objects existed, but its migration-ledger data section is unreadable.
- **0037 original SQL text:** NOT recovered.
- No backup was restored. No database or migration ledger was modified.
