-- Restrict Better Auth's shared counters to the dedicated application DB roles.
-- Supabase API roles and the broad service_role must not read or mutate auth counters.
ALTER TABLE public."rateLimit" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public."rateLimit" FROM PUBLIC;

DO $$
DECLARE
  role_name text;
  policy_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE public."rateLimit" FROM %I', role_name);
    END IF;
  END LOOP;

  FOREACH role_name IN ARRAY ARRAY['fpct_local_app', 'fpct_staging_runtime'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."rateLimit" TO %I',
        role_name
      );
      policy_name := 'rate_limit_' || role_name;
      EXECUTE format('DROP POLICY IF EXISTS %I ON public."rateLimit"', policy_name);
      EXECUTE format(
        'CREATE POLICY %I ON public."rateLimit" FOR ALL TO %I USING (true) WITH CHECK (true)',
        policy_name,
        role_name
      );
    END IF;
  END LOOP;
END
$$;

COMMENT ON TABLE public."rateLimit" IS
  'Better Auth shared counters. RLS permits only dedicated application runtime roles; public API roles and service_role are denied.';
