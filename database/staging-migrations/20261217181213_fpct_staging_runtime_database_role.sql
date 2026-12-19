-- Recovered verbatim from supabase_migrations.schema_migrations.
-- Original ledger version: 20261217181213
-- Original migration name: fpct_staging_runtime_database_role
-- Staging-only. Contains the original LOGIN role setup; the subsequent pending migration
-- intentionally disables login until the runtime credential is configured.
-- Do not run against local or production databases without review.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime') THEN
    CREATE ROLE fpct_staging_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  ELSE
    ALTER ROLE fpct_staging_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA app, public TO fpct_staging_runtime;

GRANT SELECT, INSERT, UPDATE ON app.member_profiles TO fpct_staging_runtime;
GRANT SELECT, INSERT ON app.audit_log TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.members TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.visitors TO fpct_staging_runtime;
GRANT SELECT, INSERT ON app.visitor_follow_ups TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.attendance_sessions TO fpct_staging_runtime;
GRANT SELECT, INSERT ON app.attendance_records TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.ministries, app.ministry_assignments, app.ministry_activities TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.prayer_requests, app.pastoral_cases, app.pastoral_case_notes, app.discipleship_paths, app.discipleship_enrollments, app.discipleship_check_ins TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.service_requests TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.email_campaigns, app.email_campaign_recipients TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.media_assets TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.church_events, app.event_registrations, app.sermons TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.giving_funds, app.giving_records, app.expense_categories, app.expenses TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.church_settings TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.announcements, app.notifications, app.report_delivery_log, app.report_email_recipients TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user", public.account, public.session, public.verification TO fpct_staging_runtime;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app, public TO fpct_staging_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app GRANT SELECT, INSERT, UPDATE ON TABLES TO fpct_staging_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app GRANT USAGE, SELECT ON SEQUENCES TO fpct_staging_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fpct_staging_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO fpct_staging_runtime;

DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname IN ('app', 'public')
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = t.schemaname
        AND tablename = t.tablename
        AND policyname = 'fpct_staging_runtime_access'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I.%I FOR ALL TO %I USING (true) WITH CHECK (true)',
        'fpct_staging_runtime_access', t.schemaname, t.tablename, 'fpct_staging_runtime'
      );
    END IF;
  END LOOP;
END
$$;

ALTER ROLE fpct_staging_runtime SET search_path = public, app;
COMMENT ON ROLE fpct_staging_runtime IS 'FPCT staging Next.js server runtime. Least-privilege table grants; RLS access is scoped to this private backend login.';
