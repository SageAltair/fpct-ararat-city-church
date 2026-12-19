-- Recovered verbatim from supabase_migrations.schema_migrations.
-- Original ledger version: 20261217115026
-- Original migration name: fpct_staging_database_security_hardening
-- Staging-only. Do not run against local or production databases without review.

-- Enable default-deny RLS across the private application schema and Better Auth tables.
DO $$
DECLARE target record;
BEGIN
  FOR target IN
    SELECT n.nspname AS schema_name, c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('app', 'public')
      AND c.relkind IN ('r', 'p')
    ORDER BY n.nspname, c.relname
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', target.schema_name, target.table_name);
  END LOOP;
END
$$;

-- Remove the Data API roles' access to Better Auth data and the entire custom public schema.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE USAGE ON SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO postgres, service_role, supabase_admin;

-- Future public objects created by the postgres migration owner must not become API-readable by default.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- Pin application trigger function name resolution to trusted built-ins.
ALTER FUNCTION app.set_updated_at() SET search_path = pg_catalog;
ALTER FUNCTION app.prevent_last_super_admin_removal() SET search_path = pg_catalog;
