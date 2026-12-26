-- Durable, privacy-safe operational alert incidents and deduplication state.
-- Event identity is restricted to the application's allowlisted event/operation pairs.
CREATE TABLE IF NOT EXISTS app.operational_alert_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deduplication_key text NOT NULL UNIQUE
    CHECK (length(deduplication_key) BETWEEN 1 AND 256),
  event_name text NOT NULL CHECK (event_name IN (
    'scheduled_job_failed',
    'email_webhook_failed',
    'email_campaign_delivery_failed',
    'media_storage_failed',
    'health_check_failed'
  )),
  operation text NOT NULL,
  route text NOT NULL CHECK (route IN (
    'infrastructure',
    'scheduled-operations',
    'communications',
    'content-operations'
  )),
  severity text NOT NULL CHECK (severity IN ('critical', 'error')),
  first_seen_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  occurrence_count bigint NOT NULL DEFAULT 1 CHECK (occurrence_count > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_at timestamptz,
  last_notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (first_seen_at <= last_seen_at),
  CHECK ((status = 'open' AND resolved_at IS NULL) OR (status = 'resolved' AND resolved_at IS NOT NULL)),
  CHECK (deduplication_key = 'fpct-ararat-city-church:' || event_name || ':' || operation),
  CHECK (
    (event_name = 'scheduled_job_failed' AND operation IN (
      'monthly_church_reports','visitor_follow_up_daily','analytics_retention_daily','event_waitlist_hourly'
    ) AND route = 'scheduled-operations' AND severity = 'error')
    OR (event_name = 'email_webhook_failed' AND operation IN ('database_connect','persist_event')
      AND route = 'communications' AND severity = 'error')
    OR (event_name = 'email_campaign_delivery_failed' AND operation IN ('recipient_attempt','campaign_execution')
      AND route = 'communications' AND severity = 'error')
    OR (event_name = 'media_storage_failed' AND operation IN (
      'upload','download','quarantine','restore','delete','visibility','listing'
    ) AND route = 'content-operations' AND severity = 'error')
    OR (event_name = 'health_check_failed' AND operation IN ('database','media_storage')
      AND route = 'infrastructure' AND severity = 'critical')
  )
);

CREATE INDEX IF NOT EXISTS operational_alert_incidents_open_last_seen_idx
  ON app.operational_alert_incidents (last_seen_at DESC)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS operational_alert_incidents_status_updated_idx
  ON app.operational_alert_incidents (status, updated_at DESC);

ALTER TABLE app.operational_alert_incidents ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'app'
       AND tablename = 'operational_alert_incidents' AND policyname = 'operational_alert_incidents_local_app') THEN
    CREATE POLICY operational_alert_incidents_local_app ON app.operational_alert_incidents
      FOR ALL TO fpct_local_app USING (true) WITH CHECK (true);
    GRANT SELECT, INSERT, UPDATE ON app.operational_alert_incidents TO fpct_local_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'app'
       AND tablename = 'operational_alert_incidents' AND policyname = 'operational_alert_incidents_staging_runtime') THEN
    CREATE POLICY operational_alert_incidents_staging_runtime ON app.operational_alert_incidents
      FOR ALL TO fpct_staging_runtime USING (true) WITH CHECK (true);
    GRANT SELECT, INSERT, UPDATE ON app.operational_alert_incidents TO fpct_staging_runtime;
  END IF;
END $$;

COMMENT ON TABLE app.operational_alert_incidents IS
  'Deduplicated operational incident state. Stores allowlisted event identity and timestamps only; no request, member, recipient, provider, token, exception, or content payloads.';
