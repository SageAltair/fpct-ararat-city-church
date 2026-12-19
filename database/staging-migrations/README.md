# FPCT staging-only migrations

These files preserve the original SQL for four staging-specific migrations. Their SQL was recovered from the authoritative `supabase_migrations.schema_migrations.statements` ledger on staging project `hbwisnsgduwnphqrmcjp` on 2026-12-18. The original versions and names are recorded in each file.

These are historical source records, not a portable migration bundle:
- Do not run them against local or production databases.
- Do not replay them against the already-provisioned staging database.
- The runtime role migration is followed by an intentional `NOLOGIN` migration. The role's later credential activation is a separate operational step.
- Keep these files separate from the numbered portable migrations under `database/migrations`.

The staging migration ledger remains the source of truth for applied state. This directory restores missing source provenance only.
