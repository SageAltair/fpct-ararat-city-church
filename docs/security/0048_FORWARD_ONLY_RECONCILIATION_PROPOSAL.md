# Migration 0048: catalog-attested reconciliation proposal

**Date:** 2026-12-29\
**Status:** The fail-closed gate is implemented locally but is not approved or enabled. No migration was applied.\
**Scope:** local FPCT migration history only. Staging and production are excluded.

## Decision required

The local migration runner now passes the previously approved 0024 catalog attestation, then stops at:

`0048_sermon_featured_image.sql`

The applied ledger row and current checked-in SQL have different checksums. The exact SQL bytes originally applied on 2026-12-26 have not been recovered.

A read-only inspection confirms that the current database contains the schema postconditions described by the current 0048 migration. This proves the present schema state, not byte-for-byte equivalence with the historical SQL.

The proposed safe path is a narrowly scoped, fail-closed catalog attestation. It preserves the immutable ledger row and current migration file. It does not fabricate or rewrite historical SQL.

## Verified evidence

### Migration source and checksum

- Migration: `0048_sermon_featured_image.sql`
- Ledger checksum: `0aa76c5b3c84dc7d8fff292479f3b78f1faf605603e7f989d18eb69463f2dbe8`
- Ledger applied time: `2026-12-26T22:31:47.611Z`
- Current canonical SQL checksum: `589f4fd0f144b81f7a348933081eccf379a96a0407840618b62c16a91cb4731c`
- Current migration source is clean in the working tree and has one tracked Git version, commit `50b004d`.
- A read-only scan of 48 unreachable Git blobs found one matching source blob, which contains the current migration content. No alternate historical source was found in the sibling FPCT preservation snapshots inspected.
- The local migration ledger contains 48 rows.

### Local database identity and catalog state

The inspection ran in a read-only transaction and verified:
- Database: `fpct_ararat_city_church_local`
- Server address: loopback (`127.0.0.1`)
- Role: `fpct_local_migrator`
- Ledger row: the checksum and applied timestamp listed above.
- `app.sermons.featured_image_url`: nullable `text`, no default.
- `sermons_featured_image_url_https_or_local_check`: present and validated.
- Constraint definition: value is NULL, starts with `https://`, or matches `/api/public/media/files/[A-Za-z0-9._-]+`.

The status command was also run read-only. It passed the approved 0024 attestation and stopped at the 0048 checksum mismatch. No migration was applied.

## Proposed fail-closed attestation

If approved, the runner change would:

1. Preserve the original 0048 ledger checksum and applied timestamp unchanged.
2. Preserve the checked-in 0048 SQL unchanged.
3. Pin the exact migration name, ledger checksum and current canonical SQL checksum.
4. Query the local PostgreSQL catalog read-only and verify the exact column metadata and validated constraint definition.
5. Hash the catalog evidence and compare it with the pinned fingerprint below. Any difference fails closed.
6. Require a separate explicit environment approval matching the exact manifest hash below before migration status can accept 0048.
7. Keep all other migration checksum mismatches strict. No generic checksum bypass or baseline is introduced.

### Pinned evidence

- Catalog fingerprint SHA-256: `48eb0ebf7139ab54829bfa1992b8683d642963baa73da84df6a1f2b59bc655e7`
- Manifest SHA-256 (approval value): `59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad`

The approval variable would be:

`FPCT_APPROVE_0048_CATALOG_ATTESTATION=59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad`

This value must not be added to the environment or enabled by the implementation itself. It is for the reviewer to set only after accepting the limitation below.

## Residual limitation

Catalog attestation proves the pinned current schema/security postconditions. It does **not** prove that the exact historical SQL bytes applied on 2026-12-26 match the current checked-in migration.

If this limitation is not acceptable, the only valid alternative is to recover the exact original SQL from the machine or artifact that applied it. Do not edit the ledger checksum, rewrite the historical migration, or add an unverified compatibility exception.

## Not done

- No 0048 migration file or ledger row was changed.
- No migration runner bypass or attestation allowlist entry was added.
- No migration was applied.
- No persistent database object, role, grant or record was changed.
- Staging and production were not accessed or changed.

## Approval gate

**BLOCKED pending explicit approval of manifest hash `59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad` and acceptance of the residual limitation above.**


## Implementation and verification update - 2026-12-29

The local migration runner now has a dedicated 0048 attestation path. It is limited to this exact migration name and the pinned ledger/current-SQL/catalog hashes. Other migration mismatches remain strict. The gate requires `FPCT_APPROVE_0048_CATALOG_ATTESTATION`; no approval value was added to `.env.local`.

- **PASS:** `pnpm test:migration-checksum`, including the pinned 0048 manifest approval hash and rejection of an incorrect or missing value.
- **PASS:** `pnpm typecheck`.
- **PASS:** targeted ESLint for `scripts/migrate-church.ts`, `scripts/migration-0048-catalog-attestation.ts` and `scripts/test-migration-checksum.ts`.
- **PASS:** `git diff --check` (only existing LF/CRLF working-copy notices).
- **PASS:** read-only `pnpm db:migrate:church:status` verified the 0048 catalog fingerprint and stopped at the explicit approval gate with the expected manifest hash.
- **NOT RUN:** migration apply. The migration runner was never invoked in apply mode.
- **NOT TOUCHED:** staging and production. No deployment, commit or push.


## Approval and read-only verification - 2026-12-29

**Decision:** The repository owner explicitly approved the catalog-attestation approach and accepted the stated limitation for manifest SHA-256 `59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad`.

**Verification:** `pnpm db:migrate:church:status` was run with the exact approval value supplied only to that process environment. The value was removed from the process environment afterward and was not written to `.env.local`, Vercel, or another persistent configuration.

- **PASS:** 0024 catalog attestation.
- **PASS:** 0048 catalog fingerprint and explicit approval gate.
- **PASS:** migration ledger validation; 48 migrations are recorded as applied.
- **PENDING:** 0049_operational_alert_delivery_claims.sql.
- **PENDING:** 0050_operational_alert_provider_receipt.sql.
- **NOT RUN:** migration apply. No DDL or ledger writes were performed by the `--status` path.
- **NOT TOUCHED:** staging, production, Vercel configuration, deployment, commit or push.

The 0048 historical-source limitation remains accepted: catalog attestation verifies the pinned schema/security postconditions but does not recover or prove the exact historical SQL bytes. This approval does not authorize migration execution. Any apply operation remains subject to a separate backup/restore gate and explicit authorization.
