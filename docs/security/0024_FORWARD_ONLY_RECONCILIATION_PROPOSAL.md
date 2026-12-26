# Migration 0024: forward-only reconciliation proposal

Date: 2026-12-24
Status: PROPOSAL ONLY - NOT APPROVED OR EXECUTED
Scope: local FPCT migration history; staging and production excluded.

## Decision summary

The exact SQL bytes originally applied for `0024_financial_period_controls.sql` have not been recovered. Eight independent local database backups corroborate the immutable ledger checksum `b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd` and application time `2026-12-18 21:29:33.647893+03`. The current checked-in SQL has canonical SHA-256 `d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46` and therefore cannot be represented as the exact original source.

A fresh, read-only catalog audit confirms the main 0024 schema effects currently exist. This is strong evidence of schema state, but it is NOT proof of byte-for-byte historical source equivalence. Do not add 0024 to the checksum compatibility allowlist on the present evidence.

## Recovery work completed

- Eight independent database backups contain the same applied 0024 ledger row, checksum, timestamp, execution duration and migrator role.
- Tracked Git history contains only the current version, committed after the applied timestamp.
- All 47 unreachable Git blobs were scanned; none contained 0024 source text.
- 2,595 project/workspace text files were scanned for migration-specific SQL identifiers; no additional exact source was found.
- VS Code local history and the available Antigravity workspace history were inspected; no source copy was found.
- Local AI/editor session histories were searched. A Codex session contained the current tracked SQL text, not an earlier version.
- A temporary SQL file found in `%LOCALAPPDATA%\Temp` was rejected as source evidence: it is the current migration with line breaks removed and a BOM added; its SHA-256 does not match the ledger.
- The `fpct-ledger-0024.sql` temp artifact contains migration-ledger data only, not the original DDL source.
- No backup was restored and no database or ledger data was changed.

## Fresh local catalog evidence

A new read-only transaction queried the live local database and confirmed:

- Ledger row: checksum `b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd`, applied at `2026-12-18T18:29:33.647Z` (UTC).
- `app.finance_period_closings` exists with all 13 expected columns and expected nullability/defaults.
- Primary key, month-start check, amount checks, cash arithmetic checks, notes length, status and reviewer-state checks exist.
- Both user foreign keys use `ON DELETE RESTRICT`.
- `finance_period_closings_status_idx` exists.
- Both trigger functions exist; their definitions match the current migration's function bodies.
- All three expected triggers exist and are enabled.
- RLS is enabled and the `fpct_server_runtime_access` policy for `fpct_local_app` is present.
- Current table grants are SELECT, INSERT and UPDATE for `fpct_local_app`.

The query ran inside `BEGIN READ ONLY` and was rolled back/committed without DDL or DML.

## Recommended path if exact source remains unavailable

Use a separately approved **catalog-attested historical reconciliation**, not a fabricated source and not a ledger edit. The proposal would:

1. Preserve the original 0024 ledger checksum and timestamp unchanged.
2. Preserve the current migration SQL unchanged; do not claim it is the original applied source.
3. Add a separate, reviewable reconciliation manifest that pins the current SQL canonical hash and the original ledger checksum.
4. Add read-only catalog assertions for every object listed above, including full column types/defaults, constraint definitions, function definitions, trigger definitions/enabled state, RLS/policy and grants. Any mismatch fails closed.
5. Require a recorded human approval of the source-equivalence limitation and manifest hash before the migration runner may treat 0024 as historically attested and continue. No silent fallback and no generic checksum override.
6. Validate the attestation and the remaining migration chain against a disposable restore of a verified local backup first. Keep the original database untouched until that test passes.
7. Only then consider applying pending migrations to the normal local database. Staging requires its own complete backup/restore gate and separate authorization. Production remains out of scope.

This approach proves the expected schema postconditions, not the exact historical SQL text. That residual limitation must remain visible in release evidence. If the required reviewers do not accept that limitation, the only acceptable route is to recover the exact source from the original authoring machine, source-control backup, or original deployment artifact.

## Not approved / not done

- No 0024 compatibility allowlist entry was added.
- No migration runner bypass or schema baseline was introduced.
- No ledger checksum, migration file, database object, role, grant or row was modified for this investigation.
- No migration was applied.
- Staging and production were not accessed or changed.

## Gate

**BLOCKED pending explicit approval of the catalog-attested alternative or exact recovery of the original SQL.** Do not execute the proposal automatically.
