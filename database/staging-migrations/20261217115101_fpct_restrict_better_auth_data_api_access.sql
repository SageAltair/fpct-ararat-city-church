-- Recovered verbatim from supabase_migrations.schema_migrations.
-- Original ledger version: 20261217115101
-- Original migration name: fpct_restrict_better_auth_data_api_access
-- Staging-only. Do not run against local or production databases without review.

REVOKE ALL PRIVILEGES ON TABLE public."user", public."session", public."account", public."verification" FROM service_role;
