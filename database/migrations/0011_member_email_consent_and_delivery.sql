ALTER TABLE app.members ADD COLUMN IF NOT EXISTS email_communications_consent boolean NOT NULL DEFAULT false;
ALTER TABLE app.members ADD COLUMN IF NOT EXISTS email_consent_at timestamptz;
ALTER TABLE app.members ADD COLUMN IF NOT EXISTS email_consent_source text;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='members_email_consent_timestamp' AND conrelid='app.members'::regclass) THEN
  ALTER TABLE app.members ADD CONSTRAINT members_email_consent_timestamp CHECK ((email_communications_consent=false) OR email_consent_at IS NOT NULL) NOT VALID;
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS app.email_campaign_recipients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES app.email_campaigns(id) ON DELETE RESTRICT,
 member_id uuid NOT NULL REFERENCES app.members(id) ON DELETE RESTRICT,
 recipient_email text NOT NULL,
 status text NOT NULL CHECK(status IN ('sent','failed')),
 provider_message_id text,
 error_message text,
 sent_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(campaign_id,member_id)
);
CREATE INDEX IF NOT EXISTS email_campaign_recipients_campaign_idx ON app.email_campaign_recipients(campaign_id,status);
GRANT SELECT,INSERT,UPDATE ON app.email_campaign_recipients TO fpct_local_app;
COMMENT ON COLUMN app.members.email_communications_consent IS 'Member-controlled opt-in for church email campaigns. Defaults to false.';
COMMENT ON TABLE app.email_campaign_recipients IS 'Per-recipient delivery outcomes for campaign audit and retry control.';
