CREATE TABLE IF NOT EXISTS app.ministry_monthly_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ministry_id uuid NOT NULL REFERENCES app.ministries(id) ON DELETE RESTRICT,
 period_start date NOT NULL,
 period_end date NOT NULL,
 submitted_by text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
 reviewed_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 activity_count integer NOT NULL DEFAULT 0 CHECK(activity_count >= 0),
 attendance_count integer NOT NULL DEFAULT 0 CHECK(attendance_count >= 0),
 unique_participants integer NOT NULL DEFAULT 0 CHECK(unique_participants >= 0),
 goals jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(goals)='array'),
 highlights text NOT NULL DEFAULT '',
 challenges text NOT NULL DEFAULT '',
 support_needed text NOT NULL DEFAULT '',
 next_month_plan text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','needs_revision','approved')),
 reviewer_feedback text,
 submitted_at timestamptz,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT ministry_monthly_reports_period_check CHECK(period_end >= period_start AND period_start = date_trunc('month',period_start)::date AND period_end = (date_trunc('month',period_start) + interval '1 month - 1 day')::date),
 CONSTRAINT ministry_monthly_reports_one_per_period UNIQUE(ministry_id,period_start)
);
CREATE INDEX IF NOT EXISTS ministry_monthly_reports_period_status_idx ON app.ministry_monthly_reports(period_start DESC,status);
CREATE INDEX IF NOT EXISTS ministry_monthly_reports_ministry_idx ON app.ministry_monthly_reports(ministry_id,period_start DESC);
DROP TRIGGER IF EXISTS ministry_monthly_reports_set_updated_at ON app.ministry_monthly_reports;
CREATE TRIGGER ministry_monthly_reports_set_updated_at BEFORE UPDATE ON app.ministry_monthly_reports FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
GRANT SELECT,INSERT,UPDATE ON app.ministry_monthly_reports TO fpct_local_app;
COMMENT ON TABLE app.ministry_monthly_reports IS 'Monthly ministry leader reports with measurable goals and pastoral review workflow.';
