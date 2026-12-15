CREATE SCHEMA IF NOT EXISTS app;

CREATE TABLE IF NOT EXISTS app.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_number text NOT NULL UNIQUE,
  auth_user_id text UNIQUE REFERENCES public."user"(id) ON DELETE SET NULL,
  first_name text NOT NULL,
  middle_name text,
  last_name text NOT NULL,
  preferred_name text,
  email text,
  phone_number text,
  alternate_phone text,
  date_of_birth date,
  gender text CHECK (gender IN ('female', 'male', 'other', 'undisclosed')),
  marital_status text CHECK (marital_status IN ('single', 'married', 'widowed', 'divorced', 'undisclosed')),
  address_line text,
  ward text,
  district text,
  region text NOT NULL DEFAULT 'Singida',
  country text NOT NULL DEFAULT 'Tanzania',
  preferred_locale text NOT NULL DEFAULT 'sw' CHECK (preferred_locale IN ('sw', 'en')),
  membership_status text NOT NULL DEFAULT 'active'
    CHECK (membership_status IN ('active', 'inactive', 'transferred', 'deceased')),
  membership_date date,
  baptism_status text NOT NULL DEFAULT 'unknown'
    CHECK (baptism_status IN ('baptized', 'not_baptized', 'unknown')),
  baptism_date date,
  ministry_interests text[] NOT NULL DEFAULT '{}',
  emergency_contact_name text,
  emergency_contact_phone text,
  notes text,
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT members_email_lowercase CHECK (email IS NULL OR email = lower(email)),
  CONSTRAINT members_baptism_date_consistency CHECK (baptism_date IS NULL OR baptism_status = 'baptized')
);

CREATE UNIQUE INDEX IF NOT EXISTS members_email_unique_active
  ON app.members (lower(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
DROP INDEX IF EXISTS app.members_phone_unique_active;
CREATE INDEX IF NOT EXISTS members_phone_search_idx
  ON app.members (phone_number) WHERE phone_number IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS members_name_search_idx
  ON app.members (lower(last_name), lower(first_name)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS members_status_created_idx
  ON app.members (membership_status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS members_auth_user_idx ON app.members (auth_user_id);

CREATE OR REPLACE FUNCTION app.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS members_set_updated_at ON app.members;
CREATE TRIGGER members_set_updated_at
BEFORE UPDATE ON app.members
FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

COMMENT ON TABLE app.members IS
  'Church member registry. Authentication identities are optional and separate from membership records.';
COMMENT ON COLUMN app.members.notes IS
  'Restricted pastoral/administrative notes. Do not expose through general member self-service endpoints.';
