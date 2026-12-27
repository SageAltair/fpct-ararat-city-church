-- Retain the SMTP provider's acceptance receipt without storing message bodies or payloads.
ALTER TABLE app.operational_alert_incidents
  ADD COLUMN IF NOT EXISTS last_provider_message_id text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'app.operational_alert_incidents'::regclass
      AND conname = 'operational_alert_provider_message_id_length'
  ) THEN
    ALTER TABLE app.operational_alert_incidents
      ADD CONSTRAINT operational_alert_provider_message_id_length
      CHECK (last_provider_message_id IS NULL OR length(last_provider_message_id) BETWEEN 1 AND 500);
  END IF;
END $$;
