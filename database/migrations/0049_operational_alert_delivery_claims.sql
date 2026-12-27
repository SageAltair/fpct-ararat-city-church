-- Add a short-lived claim so concurrent cron invocations cannot send the same incident.
-- SMTP cannot provide exactly-once delivery; claims prevent concurrent duplicates and
-- expire after 15 minutes so interrupted attempts can be retried conservatively.
ALTER TABLE app.operational_alert_incidents
  ADD COLUMN IF NOT EXISTS notification_claimed_at timestamptz;

CREATE INDEX IF NOT EXISTS operational_alert_incidents_delivery_claim_idx
  ON app.operational_alert_incidents (notification_claimed_at, last_notified_at)
  WHERE status = 'open';
