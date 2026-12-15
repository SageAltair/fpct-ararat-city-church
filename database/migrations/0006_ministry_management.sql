CREATE SEQUENCE IF NOT EXISTS app.ministry_number_seq START 1;
CREATE TABLE IF NOT EXISTS app.ministries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ministry_number text NOT NULL UNIQUE DEFAULT ('ACC-M-' || lpad(nextval('app.ministry_number_seq')::text,6,'0')),
 name text NOT NULL CHECK(char_length(trim(name)) BETWEEN 2 AND 120),
 description text,
 ministry_type text NOT NULL DEFAULT 'general' CHECK(ministry_type IN ('worship','discipleship','outreach','care','operations','youth','children','general')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','archived')),
 meeting_schedule text,
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ministries_name_active_unique ON app.ministries(lower(name)) WHERE status <> 'archived';
CREATE TABLE IF NOT EXISTS app.ministry_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ministry_id uuid NOT NULL REFERENCES app.ministries(id) ON DELETE RESTRICT,
 member_id uuid NOT NULL REFERENCES app.members(id) ON DELETE RESTRICT,
 assignment_role text NOT NULL DEFAULT 'member' CHECK(assignment_role IN ('leader','assistant_leader','secretary','treasurer','member')),
 start_date date NOT NULL DEFAULT CURRENT_DATE,
 end_date date,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','ended')),
 notes text,
 assigned_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(end_date IS NULL OR end_date >= start_date),
 CHECK((status='active' AND end_date IS NULL) OR status='ended')
);
CREATE UNIQUE INDEX IF NOT EXISTS ministry_active_member_unique ON app.ministry_assignments(ministry_id,member_id) WHERE status='active';
CREATE UNIQUE INDEX IF NOT EXISTS ministry_one_active_leader ON app.ministry_assignments(ministry_id) WHERE status='active' AND assignment_role='leader';
CREATE INDEX IF NOT EXISTS ministry_assignments_member_idx ON app.ministry_assignments(member_id,status);
CREATE TABLE IF NOT EXISTS app.ministry_activities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ministry_id uuid NOT NULL REFERENCES app.ministries(id) ON DELETE RESTRICT,
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 2 AND 160),
 activity_type text NOT NULL DEFAULT 'meeting' CHECK(activity_type IN ('meeting','service','outreach','training','rehearsal','other')),
 activity_date date NOT NULL,
 location text,
 description text,
 attendance_count integer NOT NULL DEFAULT 0 CHECK(attendance_count >= 0),
 outcome text,
 status text NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','completed','cancelled')),
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ministry_activities_date_idx ON app.ministry_activities(ministry_id,activity_date DESC);
DROP TRIGGER IF EXISTS ministries_set_updated_at ON app.ministries;
CREATE TRIGGER ministries_set_updated_at BEFORE UPDATE ON app.ministries FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
DROP TRIGGER IF EXISTS ministry_activities_set_updated_at ON app.ministry_activities;
CREATE TRIGGER ministry_activities_set_updated_at BEFORE UPDATE ON app.ministry_activities FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
COMMENT ON TABLE app.ministries IS 'Church ministries and serving teams.';
COMMENT ON TABLE app.ministry_assignments IS 'Membership and leadership assignments within ministries, with assignment history.';
COMMENT ON TABLE app.ministry_activities IS 'Planned and completed ministry activities and outcomes.';
