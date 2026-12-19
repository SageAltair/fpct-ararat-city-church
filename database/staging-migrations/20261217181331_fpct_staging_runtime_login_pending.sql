-- Recovered verbatim from supabase_migrations.schema_migrations.
-- Original ledger version: 20261217181331
-- Original migration name: fpct_staging_runtime_login_pending
-- Staging-only. This intentionally leaves the runtime role unable to log in until
-- its connection credentials are configured and verified.
-- Do not run against local or production databases without review.

ALTER ROLE fpct_staging_runtime NOLOGIN;
