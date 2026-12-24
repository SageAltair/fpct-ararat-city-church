# Local FPCT database

The local development database is PostgreSQL. Better Auth owns identity, credential and session tables in the `public` schema. Church-specific records live in the `app` schema.

## Local roles

- `fpct_local_migrator`: owns the local database and runs schema migrations.
- `fpct_local_app`: runtime connection used by Next.js. It receives DML permissions but no schema ownership or DDL privileges.

## Commands

- `powershell -ExecutionPolicy Bypass -File .\\scripts\\provision-local.ps1`: securely provision local database roles and the database. It prompts for the PostgreSQL administrator password and stores generated project credentials in ignored `.env.local`.
- `pnpm db:auth:migrate`: create/update Better Auth tables.
- `pnpm db:migrate:church`: apply church-owned SQL migrations, including member service requests and their runtime grants.
- `powershell -ExecutionPolicy Bypass -File .\\scripts\\bootstrap-admin.ps1`: securely prompt for the first super administrator's name, email and password, then create the account only when the user table is empty.
- `pnpm dev`: start the local application.

The bootstrap wrapper passes the administrator details to the one-time script through temporary process environment variables. The password is not written to `.env.local`. Public sign-up remains disabled during normal operation.

Never commit `.env.local`, database passwords, auth secrets or production credentials.
## Migration safety

Church SQL migrations are tracked in app.schema_migrations with SHA-256 checksums. The runner takes a PostgreSQL advisory lock, applies each pending migration in its own transaction, and records the checksum in the same transaction. Applied migration files are immutable: add a new numbered SQL file for every schema change.

Useful commands:

- pnpm db:migrate:church -- --status: inspect applied and pending migrations without changing the database.
- pnpm db:migrate:church: apply only pending migrations and synchronize runtime grants.
- pnpm db:migrate:church -- --baseline-existing: one-time adoption of a verified pre-existing schema. This records the current migration checksums without executing the SQL files. Take and validate a database backup first. The command refuses to baseline when required tables, auth tables, constraints, or current publication-language data are missing or inconsistent.

The existing local database was baselined after a fresh custom-format backup and an isolated restore test. The Better Auth CLI is pinned to auth@1.7.30 to match better-auth@1.7.30 in the lockfile. Update both versions deliberately together.

The database also prevents demotion or deletion of the final super administrator with a trigger and transaction-scoped advisory lock. This protects against concurrent changes and alternate Better Auth admin endpoints, not only the custom role-management screen.


## Shared authentication rate limits

Better Auth stores request counters in public."rateLimit" (migration 0040_shared_auth_rate_limits.sql) instead of per-process memory. This keeps the configured 10 requests per 60 seconds limit consistent across application instances. The runtime role receives DML access only; DDL remains restricted to the migration role. The table contains transient rate-limit keys and timestamps, not user profile or message content. Do not apply this migration to staging or production without a verified backup and an approved deployment window.


Runtime privilege hardening: the migration runner and grant script explicitly revoke UPDATE from visitor follow-up history, pastoral case notes and anonymous engagement events. These records are append-only; staff workflows add new entries rather than editing historical rows. Retention jobs may still delete eligible analytics rows through the separately granted DELETE privilege.
