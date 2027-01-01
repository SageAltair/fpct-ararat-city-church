-- Run as fpct_local_migrator after the Better Auth and church migrations are applied.
GRANT USAGE ON SCHEMA public TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user", public.session, public.account, public.verification, public."rateLimit" TO fpct_local_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app;

-- Better Auth counters are accessible only to the dedicated local runtime role.
ALTER TABLE public."rateLimit" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."rateLimit" FROM PUBLIC;
DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE public."rateLimit" FROM %I', role_name);
    END IF;
  END LOOP;
  EXECUTE 'DROP POLICY IF EXISTS rate_limit_fpct_local_app ON public."rateLimit"';
  EXECUTE 'CREATE POLICY rate_limit_fpct_local_app ON public."rateLimit" FOR ALL TO fpct_local_app USING (true) WITH CHECK (true)';
END
$$;

GRANT USAGE ON SCHEMA app TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE ON app.member_profiles TO fpct_local_app;
GRANT SELECT, INSERT ON app.audit_log TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.members TO fpct_local_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app
  GRANT SELECT, INSERT, UPDATE ON TABLES TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app
  GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app;
REVOKE UPDATE ON app.visitor_follow_ups, app.pastoral_case_notes, app.web_engagement_events FROM fpct_local_app;
