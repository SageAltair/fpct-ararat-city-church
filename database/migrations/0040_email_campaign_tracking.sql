-- Resend webhook event log and recipient-level engagement timestamps.
ALTER TABLE app.email_campaign_recipients
 ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
 ADD COLUMN IF NOT EXISTS delivery_delayed_at timestamptz,
 ADD COLUMN IF NOT EXISTS bounced_at timestamptz,
 ADD COLUMN IF NOT EXISTS complained_at timestamptz,
 ADD COLUMN IF NOT EXISTS opened_at timestamptz,
 ADD COLUMN IF NOT EXISTS clicked_at timestamptz;
CREATE TABLE IF NOT EXISTS app.email_campaign_events (
 id bigserial PRIMARY KEY,
 provider_event_id text NOT NULL UNIQUE,
 provider_message_id text NOT NULL,
 recipient_email text,
 event_type text NOT NULL CHECK(event_type IN ('email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained','email.opened','email.clicked','email.failed','email.suppressed')),
 occurred_at timestamptz NOT NULL,
 link_host text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_campaign_events_message_idx ON app.email_campaign_events(provider_message_id,occurred_at);
CREATE INDEX IF NOT EXISTS email_campaign_recipients_provider_idx ON app.email_campaign_recipients(provider_message_id) WHERE provider_message_id IS NOT NULL;
DO $fpct$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='fpct_local_app') THEN
  GRANT SELECT,INSERT,UPDATE ON app.email_campaign_recipients TO fpct_local_app;
  GRANT SELECT,INSERT ON app.email_campaign_events TO fpct_local_app;
  GRANT USAGE,SELECT ON SEQUENCE app.email_campaign_events_id_seq TO fpct_local_app;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='fpct_staging_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON app.email_campaign_recipients TO fpct_staging_runtime;
  GRANT SELECT,INSERT ON app.email_campaign_events TO fpct_staging_runtime;
  GRANT USAGE,SELECT ON SEQUENCE app.email_campaign_events_id_seq TO fpct_staging_runtime;
 END IF;
END $fpct$;
