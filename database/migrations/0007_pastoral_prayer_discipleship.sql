CREATE TABLE IF NOT EXISTS app.prayer_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_number text NOT NULL UNIQUE DEFAULT ('ACC-PR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 member_id uuid REFERENCES app.members(id) ON DELETE SET NULL,
 submitted_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 requester_name text NOT NULL CHECK(char_length(trim(requester_name)) BETWEEN 2 AND 160),
 subject text NOT NULL CHECK(char_length(trim(subject)) BETWEEN 2 AND 160),
 request_text text NOT NULL CHECK(char_length(trim(request_text)) BETWEEN 5 AND 5000),
 confidentiality text NOT NULL DEFAULT 'pastoral' CHECK(confidentiality IN ('pastoral','leadership')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','praying','answered','closed')),
 assigned_to text REFERENCES public."user"(id) ON DELETE SET NULL,
 response_notes text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 closed_at timestamptz,
 CHECK((status='closed' AND closed_at IS NOT NULL) OR status<>'closed')
);
CREATE INDEX IF NOT EXISTS prayer_requests_status_idx ON app.prayer_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS prayer_requests_submitter_idx ON app.prayer_requests(submitted_by,created_at DESC);
CREATE TABLE IF NOT EXISTS app.pastoral_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_number text NOT NULL UNIQUE DEFAULT ('ACC-PC-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 member_id uuid NOT NULL REFERENCES app.members(id) ON DELETE RESTRICT,
 case_type text NOT NULL CHECK(case_type IN ('counselling','bereavement','family','health','material_support','spiritual_growth','other')),
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','referred','resolved','closed')),
 assigned_to text REFERENCES public."user"(id) ON DELETE SET NULL,
 opened_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 summary text NOT NULL CHECK(char_length(trim(summary)) BETWEEN 5 AND 2000),
 opened_at timestamptz NOT NULL DEFAULT now(),
 due_date date,
 closed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pastoral_cases_member_idx ON app.pastoral_cases(member_id,created_at DESC);
CREATE INDEX IF NOT EXISTS pastoral_cases_queue_idx ON app.pastoral_cases(status,priority,created_at DESC);
CREATE TABLE IF NOT EXISTS app.pastoral_case_notes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_id uuid NOT NULL REFERENCES app.pastoral_cases(id) ON DELETE RESTRICT,
 note text NOT NULL CHECK(char_length(trim(note)) BETWEEN 2 AND 4000),
 visibility text NOT NULL DEFAULT 'pastoral' CHECK(visibility IN ('pastoral','case_team')),
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pastoral_case_notes_case_idx ON app.pastoral_case_notes(case_id,created_at DESC);
CREATE TABLE IF NOT EXISTS app.discipleship_paths (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 path_number text NOT NULL UNIQUE DEFAULT ('ACC-DP-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 name text NOT NULL CHECK(char_length(trim(name)) BETWEEN 2 AND 140),
 description text,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS discipleship_path_name_active_unique ON app.discipleship_paths(lower(name)) WHERE status='active';
CREATE TABLE IF NOT EXISTS app.discipleship_enrollments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 path_id uuid NOT NULL REFERENCES app.discipleship_paths(id) ON DELETE RESTRICT,
 member_id uuid NOT NULL REFERENCES app.members(id) ON DELETE RESTRICT,
 mentor_user_id text REFERENCES public."user"(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','completed','withdrawn')),
 started_on date NOT NULL DEFAULT CURRENT_DATE,
 target_date date,
 completed_at timestamptz,
 notes text,
 enrolled_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(target_date IS NULL OR target_date>=started_on),
 CHECK((status='completed' AND completed_at IS NOT NULL) OR status<>'completed')
);
CREATE UNIQUE INDEX IF NOT EXISTS discipleship_one_active_path_member ON app.discipleship_enrollments(path_id,member_id) WHERE status IN ('active','paused');
CREATE INDEX IF NOT EXISTS discipleship_enrollments_member_idx ON app.discipleship_enrollments(member_id,status);
CREATE TABLE IF NOT EXISTS app.discipleship_check_ins (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 enrollment_id uuid NOT NULL REFERENCES app.discipleship_enrollments(id) ON DELETE RESTRICT,
 session_date date NOT NULL DEFAULT CURRENT_DATE,
 progress text NOT NULL CHECK(char_length(trim(progress)) BETWEEN 2 AND 2000),
 next_steps text,
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS discipleship_checkins_enrollment_idx ON app.discipleship_check_ins(enrollment_id,session_date DESC);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['prayer_requests','pastoral_cases','discipleship_paths','discipleship_enrollments'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS %I_set_updated_at ON app.%I',t,t);
  EXECUTE format('CREATE TRIGGER %I_set_updated_at BEFORE UPDATE ON app.%I FOR EACH ROW EXECUTE FUNCTION app.set_updated_at()',t,t);
 END LOOP;
END $$;
COMMENT ON TABLE app.prayer_requests IS 'Private prayer requests with pastoral assignment and controlled status.';
COMMENT ON TABLE app.pastoral_cases IS 'Restricted pastoral care case records. Access is limited to authorized pastoral roles.';
COMMENT ON TABLE app.pastoral_case_notes IS 'Append-only confidential pastoral case notes.';
COMMENT ON TABLE app.discipleship_paths IS 'Church discipleship pathways.';
COMMENT ON TABLE app.discipleship_enrollments IS 'Member enrollment and mentoring in discipleship pathways.';
COMMENT ON TABLE app.discipleship_check_ins IS 'Progress notes and next steps for discipleship journeys.';
