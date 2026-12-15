CREATE SEQUENCE IF NOT EXISTS app.visitor_number_seq START 1;

CREATE TABLE IF NOT EXISTS app.visitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_number text NOT NULL UNIQUE DEFAULT (
    'ACC-V-' || lpad(nextval('app.visitor_number_seq')::text, 6, '0')
  ),
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone_number text,
  email text,
  visit_date date NOT NULL DEFAULT CURRENT_DATE,
  first_visit boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'sunday_service'
    CHECK (source IN ('sunday_service', 'event', 'website', 'invitation', 'community_outreach', 'other')),
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'connected', 'converted', 'archived')),
  preferred_locale text NOT NULL DEFAULT 'sw'
    CHECK (preferred_locale IN ('sw', 'en')),
  consent_to_contact boolean NOT NULL DEFAULT false,
  assigned_to text REFERENCES public."user"(id) ON DELETE SET NULL,
  next_follow_up_at date,
  converted_member_id uuid REFERENCES app.members(id) ON DELETE SET NULL,
  notes text,
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT visitors_email_lowercase CHECK (email IS NULL OR email = lower(email)),
  CONSTRAINT visitors_contact_required CHECK (phone_number IS NOT NULL OR email IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS visitors_email_unique_active
  ON app.visitors (lower(email)) WHERE email IS NOT NULL AND archived_at IS NULL;
CREATE INDEX IF NOT EXISTS visitors_status_created_idx
  ON app.visitors (status, created_at DESC) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS visitors_follow_up_due_idx
  ON app.visitors (next_follow_up_at) WHERE archived_at IS NULL AND status NOT IN ('converted', 'archived');
CREATE INDEX IF NOT EXISTS visitors_name_search_idx
  ON app.visitors (lower(last_name), lower(first_name)) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS visitors_phone_search_idx
  ON app.visitors (phone_number) WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS app.visitor_follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id uuid NOT NULL REFERENCES app.visitors(id) ON DELETE CASCADE,
  contacted_at timestamptz NOT NULL DEFAULT now(),
  channel text NOT NULL CHECK (channel IN ('phone', 'whatsapp', 'in_person', 'email', 'other')),
  outcome text NOT NULL CHECK (outcome IN ('no_answer', 'message_left', 'reached', 'invited', 'needs_pastoral_care', 'other')),
  summary text NOT NULL,
  next_follow_up_at date,
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT visitor_follow_up_summary_length CHECK (char_length(summary) BETWEEN 2 AND 1000)
);

CREATE INDEX IF NOT EXISTS visitor_follow_ups_timeline_idx
  ON app.visitor_follow_ups (visitor_id, contacted_at DESC);

DROP TRIGGER IF EXISTS visitors_set_updated_at ON app.visitors;
CREATE TRIGGER visitors_set_updated_at
BEFORE UPDATE ON app.visitors
FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

COMMENT ON TABLE app.visitors IS
  'First-time and returning church visitors, with consent-aware follow-up tracking.';
COMMENT ON TABLE app.visitor_follow_ups IS
  'Append-only contact history for visitor care. Avoid storing confidential prayer or counselling details here.';
