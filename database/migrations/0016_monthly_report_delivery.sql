CREATE TABLE IF NOT EXISTS app.report_delivery_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 delivery_key text NOT NULL UNIQUE,
 period_start date NOT NULL,
 period_end date NOT NULL,
 report_type text NOT NULL CHECK (report_type IN ('leadership','ministry')),
 ministry_id uuid REFERENCES app.ministries(id) ON DELETE SET NULL,
 recipient_email text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
 provider_message_id text,
 error_message text,
 attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
 sent_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS report_delivery_log_recent_idx ON app.report_delivery_log(created_at DESC);
CREATE INDEX IF NOT EXISTS report_delivery_log_period_idx ON app.report_delivery_log(period_start DESC,report_type,status);
GRANT SELECT,INSERT,UPDATE ON app.report_delivery_log TO fpct_local_app;
COMMENT ON TABLE app.report_delivery_log IS 'Auditable monthly report email deliveries with idempotent keys and retry tracking.';
