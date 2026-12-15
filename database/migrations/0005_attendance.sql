CREATE SEQUENCE IF NOT EXISTS app.attendance_session_number_seq START 1;

CREATE TABLE IF NOT EXISTS app.attendance_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_number text NOT NULL UNIQUE DEFAULT ('ACC-A-' || lpad(nextval('app.attendance_session_number_seq')::text, 6, '0')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 160),
  session_type text NOT NULL CHECK (session_type IN ('sunday_service','midweek_service','prayer_meeting','bible_study','ministry_meeting','special_event','other')),
  session_date date NOT NULL,
  start_time time,
  end_time time,
  venue text NOT NULL DEFAULT 'FPCT Ararat City Church, Singida',
  notes text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','cancelled')),
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES app.attendance_sessions(id) ON DELETE RESTRICT,
  member_id uuid REFERENCES app.members(id) ON DELETE RESTRICT,
  visitor_id uuid REFERENCES app.visitors(id) ON DELETE RESTRICT,
  attendee_name text,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  check_in_method text NOT NULL DEFAULT 'manual' CHECK (check_in_method IN ('manual','import','qr')),
  notes text,
  recorded_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_exactly_one_attendee CHECK (
    (member_id IS NOT NULL AND visitor_id IS NULL AND attendee_name IS NULL)
    OR (member_id IS NULL AND visitor_id IS NOT NULL AND attendee_name IS NULL)
    OR (member_id IS NULL AND visitor_id IS NULL AND attendee_name IS NOT NULL AND char_length(trim(attendee_name)) BETWEEN 2 AND 160)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS attendance_session_member_unique
  ON app.attendance_records(session_id, member_id) WHERE member_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_session_visitor_unique
  ON app.attendance_records(session_id, visitor_id) WHERE visitor_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_session_guest_unique
  ON app.attendance_records(session_id, lower(attendee_name)) WHERE attendee_name IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendance_sessions_date_idx ON app.attendance_sessions(session_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS attendance_records_session_idx ON app.attendance_records(session_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS attendance_records_member_idx ON app.attendance_records(member_id, checked_in_at DESC) WHERE member_id IS NOT NULL;

DROP TRIGGER IF EXISTS attendance_sessions_set_updated_at ON app.attendance_sessions;
CREATE TRIGGER attendance_sessions_set_updated_at
BEFORE UPDATE ON app.attendance_sessions FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

COMMENT ON TABLE app.attendance_sessions IS 'Church services, ministry gatherings and events with attendance tracking.';
COMMENT ON TABLE app.attendance_records IS 'One check-in per attendee per session. Records are retained for participation history.';
