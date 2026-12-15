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
