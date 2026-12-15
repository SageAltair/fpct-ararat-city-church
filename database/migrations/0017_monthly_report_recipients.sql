CREATE TABLE IF NOT EXISTS app.report_email_recipients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recipient_email text NOT NULL,
 display_name text,
 is_active boolean NOT NULL DEFAULT true,
 created_by text,
 updated_by text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT report_email_recipients_email_format CHECK (recipient_email = lower(trim(recipient_email)) AND recipient_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
CREATE UNIQUE INDEX IF NOT EXISTS report_email_recipients_email_unique ON app.report_email_recipients(lower(recipient_email));
CREATE INDEX IF NOT EXISTS report_email_recipients_active_idx ON app.report_email_recipients(is_active) WHERE is_active=true;
GRANT SELECT,INSERT,UPDATE,DELETE ON app.report_email_recipients TO fpct_local_app;
COMMENT ON TABLE app.report_email_recipients IS 'Approved leadership recipients for scheduled monthly church summary reports.';
