-- Automation history is required for scheduled job observability and concurrency recovery.
GRANT SELECT, INSERT, UPDATE ON TABLE app.automation_runs TO fpct_local_app;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE app.automation_runs TO fpct_staging_runtime;
  END IF;
END $$;
