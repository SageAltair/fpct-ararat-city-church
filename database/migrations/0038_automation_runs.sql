CREATE TABLE IF NOT EXISTS app.automation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 automation_key text NOT NULL CHECK(char_length(automation_key) BETWEEN 3 AND 100),
 status text NOT NULL CHECK(status IN ('running','succeeded','partial','failed')),
 started_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 result jsonb NOT NULL DEFAULT '{}'::jsonb,
 error text CHECK(error IS NULL OR char_length(error)<=1000),
 CHECK((status='running' AND completed_at IS NULL) OR (status<>'running' AND completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS automation_runs_key_started_idx ON app.automation_runs(automation_key,started_at DESC);
GRANT SELECT,INSERT,UPDATE ON app.automation_runs TO fpct_local_app;
COMMENT ON TABLE app.automation_runs IS 'Operational execution history for scheduled church automations. Contains aggregate results only, not member or visitor personal data.';
