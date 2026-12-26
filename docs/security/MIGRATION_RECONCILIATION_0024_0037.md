# Read-only migration reconciliation: 0024 and 0037

Date: 2026-12-24
Environment: local FPCT PostgreSQL only
Repository branch: `staging/task-16-role-scope-audit`
Scope: read-only catalog inspection and Git/source comparison. No database or migration-ledger writes.

## Executive result

**INCOMPLETE / MIGRATION EXECUTION BLOCKED AT 0024.** The local database contains the principal schema objects and constraints defined by the current checked-in versions of migrations 0024 and 0037. The 0024 tracked SQL does not match its applied ledger checksum. The exact applied source for 0037 has been recovered from a local release-safety snapshot and independently SHA-256 verified. The exact applied source for 0024 remains unavailable; eight independent backups corroborate its ledger checksum and application timestamp.

The catalog evidence supports that the principal effects of both migrations exist. It does not prove every historical side effect for 0024. Do not edit ledger checksums, baseline the database, or run pending migrations on this evidence alone.

## Checksum evidence

| Migration | Ledger checksum | Current SQL checksum | Result |
|---|---|---|---|
| 0024_financial_period_controls.sql | `b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd` | `d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46` | MISMATCH |
| 0037_engagement_analytics.sql | `d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47` (recovered raw source) | `6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7` (canonical SQL) | RECOVERED; strict legacy compatibility verified |

- The current files hash identically to the versions in the only tracked commits found for each path: 0024 in `bffe0ae1d579fbe31ed91c125b1bdd96621f65ee`; 0037 in `7bf2e62261c22254e03a2c20bccef7745f50f1ac`.
- The tracked Git history did not contain the original 0024 SQL. The exact 0037 SQL was subsequently recovered from the release-safety snapshot and restored to the active migration path.
- The read-only migration status command now stops only at 0024. The direct ledger query confirms 0037 matches the recovered raw source checksum; the runner verifies it using a strict name + recorded-hash + canonical-hash compatibility entry.
- The expanded original-source search for 0024 covered 47 unreachable Git blobs, 2,595 project/workspace text files, VS Code local history, available Antigravity history, and local AI/editor session logs. No exact 0024 source has been found. A Codex session contains only the current tracked SQL.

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
- **FAIL:** migration status gate, because 0024 remains unresolved. The 0037 historical source now passes strict compatibility verification.
- **INCOMPLETE:** original applied SQL recovery for 0024 and complete historical equivalence proof.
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

The 24 December giving-normalization dump (`fpct-local-before-giving-normalization-20261224.dump`, 221,480 bytes, SHA-256 `DBE619CACE39B87F9C42C3C0C5C77DE8184D9425D0AACCBEB6440ACBA8F7190B`) has a readable TOC and passes schema-only extraction. Its TOC includes `app.web_engagement_events`, its sequence, indexes and related schema objects. However, extracting its `app.schema_migrations` data entry fails with `pg_restore: could not read from input file: end of file`; therefore it cannot independently corroborate the 0037 ledger row. The live local ledger query confirmed the 0037 applied checksum; the exact source was subsequently recovered from a separate release-safety snapshot and its raw checksum independently matches the ledger.

### Recovery conclusion

- **0024 checksum and application timestamp:** recovered from eight independently named backups.
- **0024 original SQL text:** NOT recovered. The file's first tracked Git version was committed after the recorded application time, and its hash differs from the recovered ledger checksum.
- **0037 checksum:** confirmed by the live local migration ledger; the 24 December dump confirms related schema objects existed, but its migration-ledger data section is unreadable.
- **0037 original SQL text:** RECOVERED byte-for-byte from the release-safety snapshot; raw SHA-256 matches the live ledger.
- No backup was restored. No database or migration ledger was modified.


## Recovery addendum - exact 0037 source recovered - 2026-12-24

A subsequent search of sibling project preservation snapshots found an exact copy of the originally applied `0037_engagement_analytics.sql` in:

`C:\Dev\Builder\02-Projects\client\fpct-ararat-city-church-release-safety-20261223-230039\untracked\database\migrations\0037_engagement_analytics.sql`

Independent SHA-256 verification:

- Recovered snapshot file: `d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47` (1,300 bytes).
- Local `app.schema_migrations` ledger row: same checksum, applied at `2026-12-23T11:48:49.548Z`.
- The recovered file's SHA-256 exactly equals the ledger checksum. This is byte-for-byte source recovery, not an inferred reconstruction.
- The tracked `database/migrations/0037_engagement_analytics.sql` was restored byte-for-byte from the recovered applied source. Its canonical SHA-256 after line-ending normalization is `6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7`.

### Updated recovery status

- **0037 original applied SQL:** RECOVERED, restored to the active migration path, and checksum-verified from the local release-safety snapshot.
- **0024 original applied SQL:** STILL NOT RECOVERED. Its checksum and application timestamp remain corroborated by eight independent database backups, but no exact SQL source copy has been located.
- The live local migration ledger was queried read-only and independently returned both previously recorded checksums and timestamps. No migration ledger rows or database objects were changed.
- This resolves the original-source uncertainty for 0037 only. The migration runner remains blocked at 0024; do not bypass its checksum guard or apply any pending migration until 0024 is recovered or a separately reviewed forward-only reconciliation is approved.
- Remote Git refs were fetched and inspected; no additional historical version of either migration was present in the remote branch history.
- A targeted filename/content search across project roots, the correct Windows user profile, editor history and local AI session logs found no exact 0024 SQL copy. A Codex session log only reproduced the current tracked version.


The recovered 0037 source is preserved in the repository at `docs/security/recovered-migrations/0037_engagement_analytics.applied.sql`. Source and preserved copy were independently SHA-256 checked and both equal the ledger checksum. The active migration under `database/migrations/` has been restored byte-for-byte from the recovered applied source. `scripts/migration-checksum.ts` now accepts this historical checksum only when both the exact recorded ledger hash and the independently verified canonical SQL hash match.


## Historical checksum compatibility verification - 2026-12-24

The exact recovered 0037 source established that the ledger checksum was produced from the original raw SQL bytes, while the current migration runner canonicalizes line endings before hashing. The canonical checksum of the recovered SQL is `6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7`; its original raw-byte checksum is the ledger value `d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47`.

A narrow compatibility verifier now accepts a historical row only when both the exact recorded legacy checksum and the independently verified canonical SQL checksum match the allowlisted migration name. It does not change the ledger, does not accept arbitrary checksum mismatches, and rejects changed SQL or a different ledger hash. New migrations continue to use canonical checksums. The active 0037 file was restored from the recovered applied source. This also makes the verification independent of Windows LF/CRLF checkout conversion.

- `pnpm test:migration-checksum`: PASS, including canonical line endings, exact 0037 historical hash, and tamper/wrong-name/wrong-ledger rejection.
- TypeScript: PASS.
- Targeted ESLint for migration checksum, test and runner: PASS.
- Read-only `pnpm db:migrate:church:status`: still correctly BLOCKED at 0024. It no longer has a 0037 source/checksum mismatch to report first; 0024 remains unresolved.
- No database or ledger mutation occurred.


## 0024 expanded recovery and fresh catalog audit - 2026-12-24

The actual Windows user profile was identified and the search was repeated against the correct paths. A Codex session log contains the current tracked 0024 source text, not a distinct pre-application version. A temporary SQL artifact named `bffe0ae1-0024_financial_period_controls.sql` was examined and rejected: its bytes are the current tracked SQL with line breaks removed and a BOM added; its SHA-256 does not match the applied ledger checksum. The adjacent `fpct-ledger-0024.sql` contains migration-ledger data only. Neither is original-source evidence.

A fresh catalog audit ran in an explicit `BEGIN READ ONLY` transaction and confirmed the live 0024 ledger row, 13 table columns, constraints, both function definitions, all three enabled triggers, index, RLS policy and current runtime grants. No DDL/DML occurred.

The full evidence and recommended alternative are in `docs/security/0024_FORWARD_ONLY_RECONCILIATION_PROPOSAL.md`. No 0024 allowlist entry or runner bypass was added. Migration execution remains blocked pending exact source recovery or explicit approval of a catalog-attested historical reconciliation.
