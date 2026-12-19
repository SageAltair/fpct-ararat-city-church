-- Defense-in-depth for the private FPCT PostgreSQL database.
-- The Next.js server uses fpct_local_app; application RBAC remains authoritative.
-- RLS allows only this dedicated server role and leaves all other roles denied.

ALTER FUNCTION app.set_updated_at() SET search_path = pg_catalog;
ALTER FUNCTION app.prevent_last_super_admin_removal() SET search_path = pg_catalog;

ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator
  IN SCHEMA app REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator
  IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT n.nspname AS schema_name, c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('app', 'public')
      AND c.relkind IN ('r', 'p')
    ORDER BY n.nspname, c.relname
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',
      target.schema_name,
      target.table_name
    );

    EXECUTE format(
      'CREATE POLICY fpct_server_runtime_access ON %I.%I FOR ALL TO fpct_local_app USING (true) WITH CHECK (true)',
      target.schema_name,
      target.table_name
    );
  END LOOP;
END
$$;
