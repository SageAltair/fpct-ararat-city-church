-- Durable, deduplicated Resend campaign event history.
-- Apply only after the migration checksum reconciliation gate is cleared.
ALTER TABLE app.email_campaign_recipients
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_delayed_at timestamptz,
  ADD COLUMN IF NOT EXISTS bounced_at timestamptz,
  ADD COLUMN IF NOT EXISTS complained_at timestamptz,
  ADD COLUMN IF NOT EXISTS opened_at timestamptz,
  ADD COLUMN IF NOT EXISTS clicked_at timestamptz,
  ADD COLUMN IF NOT EXISTS failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS suppressed_at timestamptz;

-- Delivery suppression is distinct from consent: a hard bounce does not
-- rewrite the member's recorded opt-in, but it must block every future send.
ALTER TABLE app.members
  ADD COLUMN IF NOT EXISTS email_delivery_suppressed_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_delivery_suppressed_email text,
  ADD COLUMN IF NOT EXISTS email_delivery_suppression_reason text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='members_email_delivery_suppression_reason_check' AND conrelid='app.members'::regclass) THEN
    ALTER TABLE app.members ADD CONSTRAINT members_email_delivery_suppression_reason_check CHECK (email_delivery_suppression_reason IS NULL OR email_delivery_suppression_reason IN ('hard_bounce','provider_suppression'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS app.email_campaign_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_id text NOT NULL UNIQUE CHECK (length(provider_event_id) BETWEEN 1 AND 256),
  provider_message_id text NOT NULL CHECK (length(provider_message_id) BETWEEN 1 AND 256),
  event_type text NOT NULL CHECK (event_type IN (
    'email.sent','email.delivered','email.delivery_delayed','email.bounced',
    'email.complained','email.opened','email.clicked','email.failed','email.suppressed'
  )),
  occurred_at timestamptz NOT NULL,
  link_host text CHECK (link_host IS NULL OR length(link_host) <= 255),
  matched_recipient_count integer NOT NULL DEFAULT 0 CHECK (matched_recipient_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_campaign_events_message_idx
  ON app.email_campaign_events(provider_message_id, occurred_at);
CREATE INDEX IF NOT EXISTS email_campaign_recipients_provider_idx
  ON app.email_campaign_recipients(provider_message_id)
  WHERE provider_message_id IS NOT NULL;

ALTER TABLE app.email_campaign_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'app' AND tablename = 'email_campaign_events' AND policyname = 'email_campaign_events_local_app') THEN
    CREATE POLICY email_campaign_events_local_app ON app.email_campaign_events
      FOR INSERT TO fpct_local_app WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'app' AND tablename = 'email_campaign_events' AND policyname = 'email_campaign_events_staging_runtime') THEN
    CREATE POLICY email_campaign_events_staging_runtime ON app.email_campaign_events
      FOR INSERT TO fpct_staging_runtime WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app') THEN
    GRANT INSERT ON app.email_campaign_events TO fpct_local_app;
    GRANT SELECT (member_id, provider_message_id, recipient_email), UPDATE (delivered_at, delivery_delayed_at, bounced_at, complained_at, opened_at, clicked_at, failed_at, suppressed_at, updated_at) ON app.email_campaign_recipients TO fpct_local_app;
    GRANT SELECT (id), UPDATE (email_delivery_suppressed_at, email_delivery_suppressed_email, email_delivery_suppression_reason, email_communications_consent, email_consent_at, email_consent_source) ON app.members TO fpct_local_app;
    GRANT INSERT (actor_user_id, action, resource, resource_id, metadata) ON app.audit_log TO fpct_local_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime') THEN
    GRANT INSERT ON app.email_campaign_events TO fpct_staging_runtime;
    GRANT SELECT (member_id, provider_message_id, recipient_email), UPDATE (delivered_at, delivery_delayed_at, bounced_at, complained_at, opened_at, clicked_at, failed_at, suppressed_at, updated_at) ON app.email_campaign_recipients TO fpct_staging_runtime;
    GRANT SELECT (id), UPDATE (email_delivery_suppressed_at, email_delivery_suppressed_email, email_delivery_suppression_reason, email_communications_consent, email_consent_at, email_consent_source) ON app.members TO fpct_staging_runtime;
    GRANT INSERT (actor_user_id, action, resource, resource_id, metadata) ON app.audit_log TO fpct_staging_runtime;
  END IF;
END $$;

COMMENT ON TABLE app.email_campaign_events IS
  'Verified, deduplicated Resend events for campaign delivery observability. Stores provider IDs and click host only, not recipient addresses or full URLs.';
