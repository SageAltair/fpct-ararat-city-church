-- FPCT staging-only schema reconciliation.
-- Prepared 2026-12-21 from a read-only comparison of the staging migration ledger
-- and live app schema. DO NOT apply until a complete recoverable staging backup
-- and deployed-commit verification are recorded in STAGING_RECONCILIATION.md.
-- Never apply to local or production databases.
-- This intentionally skips 0021, which provisions local-only roles.

-- 0022 + 0023: database-level operational integrity. Use the final visitor rule
-- from 0023 so an archived converted visitor retains its member link.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='app.attendance_records'::regclass AND conname='attendance_records_exactly_one_attendee') THEN
    ALTER TABLE app.attendance_records ADD CONSTRAINT attendance_records_exactly_one_attendee
      CHECK (num_nonnulls(member_id, visitor_id, attendee_name) = 1) NOT VALID;
  END IF;
END $$;
ALTER TABLE app.attendance_records VALIDATE CONSTRAINT attendance_records_exactly_one_attendee;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='app.visitors'::regclass AND conname='visitors_conversion_requires_member_link') THEN
    ALTER TABLE app.visitors ADD CONSTRAINT visitors_conversion_requires_member_link
      CHECK ((status <> 'converted' OR converted_member_id IS NOT NULL)
        AND (converted_member_id IS NULL OR status IN ('converted', 'archived'))) NOT VALID;
  END IF;
END $$;
ALTER TABLE app.visitors VALIDATE CONSTRAINT visitors_conversion_requires_member_link;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='app.expenses'::regclass AND conname='expenses_approval_state_consistent') THEN
    ALTER TABLE app.expenses ADD CONSTRAINT expenses_approval_state_consistent
      CHECK (status NOT IN ('approved', 'rejected', 'paid') OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='app.expenses'::regclass AND conname='expenses_paid_state_consistent') THEN
    ALTER TABLE app.expenses ADD CONSTRAINT expenses_paid_state_consistent
      CHECK (status <> 'paid' OR (paid_by IS NOT NULL AND paid_at IS NOT NULL AND payment_method IS NOT NULL)) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='app.giving_records'::regclass AND conname='giving_verification_state_consistent') THEN
    ALTER TABLE app.giving_records ADD CONSTRAINT giving_verification_state_consistent
      CHECK (payment_status NOT IN ('verified', 'rejected') OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)) NOT VALID;
  END IF;
END $$;
ALTER TABLE app.expenses VALIDATE CONSTRAINT expenses_approval_state_consistent;
ALTER TABLE app.expenses VALIDATE CONSTRAINT expenses_paid_state_consistent;
ALTER TABLE app.giving_records VALIDATE CONSTRAINT giving_verification_state_consistent;

-- 0024: immutable closed finance periods. Explicit staging role policy/grants
-- replace the local-only fpct_local_app policy in the original portable migration.
CREATE TABLE IF NOT EXISTS app.finance_period_closings (
  period_start date PRIMARY KEY CHECK (extract(day FROM period_start)=1),
  opening_cash numeric(14,2) NOT NULL CHECK (opening_cash >= 0),
  cash_giving numeric(14,2) NOT NULL CHECK (cash_giving >= 0),
  cash_expenses numeric(14,2) NOT NULL CHECK (cash_expenses >= 0),
  expected_cash numeric(14,2) NOT NULL,
  counted_cash numeric(14,2) NOT NULL CHECK (counted_cash >= 0),
  variance numeric(14,2) NOT NULL,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','closed')),
  prepared_by text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  prepared_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by text REFERENCES public."user"(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  CHECK (expected_cash = opening_cash + cash_giving - cash_expenses),
  CHECK (variance = counted_cash - expected_cash),
  CHECK ((status='prepared' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR (status='closed' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by<>prepared_by))
);
CREATE INDEX IF NOT EXISTS finance_period_closings_status_idx
  ON app.finance_period_closings(status,period_start DESC);

CREATE OR REPLACE FUNCTION app.guard_closed_finance_period() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,app AS $$
DECLARE period_date date;
BEGIN
  IF TG_TABLE_NAME='giving_records' THEN
    IF TG_OP <> 'INSERT' THEN
      period_date := date_trunc('month',OLD.received_on)::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      period_date := date_trunc('month',NEW.received_on)::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
  ELSE
    IF TG_OP <> 'INSERT' AND OLD.status='paid' AND OLD.paid_at IS NOT NULL THEN
      period_date := date_trunc('month',OLD.paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
    IF TG_OP <> 'DELETE' AND NEW.status='paid' AND NEW.paid_at IS NOT NULL THEN
      period_date := date_trunc('month',NEW.paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS giving_closed_period_guard ON app.giving_records;
CREATE TRIGGER giving_closed_period_guard BEFORE INSERT OR UPDATE OR DELETE ON app.giving_records
  FOR EACH ROW EXECUTE FUNCTION app.guard_closed_finance_period();
DROP TRIGGER IF EXISTS expenses_closed_period_guard ON app.expenses;
CREATE TRIGGER expenses_closed_period_guard BEFORE INSERT OR UPDATE OR DELETE ON app.expenses
  FOR EACH ROW EXECUTE FUNCTION app.guard_closed_finance_period();

CREATE OR REPLACE FUNCTION app.guard_finance_period_closing() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,app AS $$
BEGIN
  IF TG_OP='DELETE' AND OLD.status='closed' THEN RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND OLD.status='closed' THEN RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND NEW.period_start<>OLD.period_start THEN RAISE EXCEPTION 'FINANCE_PERIOD_KEY_IMMUTABLE' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS finance_period_closing_guard ON app.finance_period_closings;
CREATE TRIGGER finance_period_closing_guard BEFORE UPDATE OR DELETE ON app.finance_period_closings
  FOR EACH ROW EXECUTE FUNCTION app.guard_finance_period_closing();
ALTER TABLE app.finance_period_closings ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='app.finance_period_closings'::regclass AND polname='fpct_staging_runtime_access') THEN
    CREATE POLICY fpct_staging_runtime_access ON app.finance_period_closings FOR ALL TO fpct_staging_runtime USING (true) WITH CHECK (true);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE ON app.finance_period_closings TO fpct_staging_runtime;
COMMENT ON TABLE app.finance_period_closings IS 'Monthly cash reconciliation and immutable closed financial periods.';

-- 0025: link attendance sessions to ministry activities.
ALTER TABLE app.attendance_sessions ADD COLUMN IF NOT EXISTS ministry_activity_id uuid
  REFERENCES app.ministry_activities(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_sessions_ministry_activity_unique
  ON app.attendance_sessions(ministry_activity_id) WHERE ministry_activity_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendance_sessions_ministry_idx
  ON app.attendance_sessions(ministry_activity_id, session_date DESC) WHERE ministry_activity_id IS NOT NULL;

-- 0026: monthly ministry reports, with staging-only RLS and least-privilege grants.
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
CREATE TRIGGER ministry_monthly_reports_set_updated_at BEFORE UPDATE ON app.ministry_monthly_reports
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
ALTER TABLE app.ministry_monthly_reports ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='app.ministry_monthly_reports'::regclass AND polname='fpct_staging_runtime_access') THEN
    CREATE POLICY fpct_staging_runtime_access ON app.ministry_monthly_reports FOR ALL TO fpct_staging_runtime USING (true) WITH CHECK (true);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE ON app.ministry_monthly_reports TO fpct_staging_runtime;
COMMENT ON TABLE app.ministry_monthly_reports IS 'Monthly ministry leader reports with measurable goals and pastoral review workflow.';

-- 0027: targeted ministry announcements. Keep public Data API roles denied.
ALTER TABLE app.announcements ADD COLUMN IF NOT EXISTS target_mode text NOT NULL DEFAULT 'all_members'
  CHECK (target_mode IN ('all_members','selected_ministries'));
CREATE TABLE IF NOT EXISTS app.announcement_ministry_targets (
  announcement_id uuid NOT NULL REFERENCES app.announcements(id) ON DELETE CASCADE,
  ministry_id uuid NOT NULL REFERENCES app.ministries(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, ministry_id)
);
CREATE INDEX IF NOT EXISTS announcement_ministry_targets_ministry_idx
  ON app.announcement_ministry_targets(ministry_id, announcement_id);
ALTER TABLE app.announcement_ministry_targets ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='app.announcement_ministry_targets'::regclass AND polname='fpct_staging_runtime_access') THEN
    CREATE POLICY fpct_staging_runtime_access ON app.announcement_ministry_targets FOR ALL TO fpct_staging_runtime USING (true) WITH CHECK (true);
  END IF;
END $$;
GRANT SELECT, INSERT, DELETE ON app.announcement_ministry_targets TO fpct_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON app.announcements TO fpct_staging_runtime;
COMMENT ON COLUMN app.announcements.target_mode IS 'all_members preserves church-wide delivery; selected_ministries restricts visibility and notifications to active ministry assignments.';
COMMENT ON TABLE app.announcement_ministry_targets IS 'Selected ministry audience for private church announcements.';

-- 0029: update the existing stale notification constraint.
ALTER TABLE app.notifications DROP CONSTRAINT IF EXISTS notifications_notification_type_check;
ALTER TABLE app.notifications ADD CONSTRAINT notifications_notification_type_check
  CHECK (notification_type IN ('announcement','event','ministry','general'));

-- 0030: distinguish general church updates from announcements.
ALTER TABLE app.announcements ADD COLUMN IF NOT EXISTS notification_category text NOT NULL DEFAULT 'announcement'
  CHECK (notification_category IN ('announcement','general'));
COMMENT ON COLUMN app.announcements.notification_category IS
  'Controls in-app notification category preference for church-wide messages; ministry-targeted notices remain announcements.';

-- 0031: member-visible pastoral response, separate from confidential internal notes.
ALTER TABLE app.prayer_requests ADD COLUMN IF NOT EXISTS member_response text;
COMMENT ON COLUMN app.prayer_requests.member_response IS
  'Pastoral response intentionally written for the requester. Kept separate from confidential internal response_notes.';

-- 0032: add the missing member record correction request type.
ALTER TABLE app.service_requests DROP CONSTRAINT IF EXISTS service_requests_request_type_check;
ALTER TABLE app.service_requests ADD CONSTRAINT service_requests_request_type_check CHECK (request_type IN (
  'baptism','child_dedication','wedding','membership_certificate','membership_letter',
  'counselling','pastoral_visit','benevolence','ministry_join','membership_correction','other'
));
COMMENT ON CONSTRAINT service_requests_request_type_check ON app.service_requests IS
  'Supported member service requests, including confidential official membership record correction requests.';
