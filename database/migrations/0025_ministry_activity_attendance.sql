ALTER TABLE app.attendance_sessions
  ADD COLUMN IF NOT EXISTS ministry_activity_id uuid
  REFERENCES app.ministry_activities(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS attendance_sessions_ministry_activity_unique
  ON app.attendance_sessions(ministry_activity_id)
  WHERE ministry_activity_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS attendance_sessions_ministry_idx
  ON app.attendance_sessions(ministry_activity_id, session_date DESC)
  WHERE ministry_activity_id IS NOT NULL;
