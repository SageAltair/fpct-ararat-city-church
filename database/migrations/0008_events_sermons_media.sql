CREATE TABLE IF NOT EXISTS app.church_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_number text NOT NULL UNIQUE DEFAULT ('ACC-EV-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 2 AND 180),
 description text,
 event_type text NOT NULL DEFAULT 'general' CHECK(event_type IN ('service','conference','fellowship','training','outreach','youth','children','general')),
 location text,
 starts_at timestamptz NOT NULL,
 ends_at timestamptz,
 registration_required boolean NOT NULL DEFAULT false,
 capacity integer CHECK(capacity IS NULL OR capacity > 0),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','cancelled','completed')),
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS church_events_public_idx ON app.church_events(status,starts_at);
CREATE TABLE IF NOT EXISTS app.event_registrations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_id uuid NOT NULL REFERENCES app.church_events(id) ON DELETE RESTRICT,
 member_id uuid REFERENCES app.members(id) ON DELETE SET NULL,
 attendee_name text NOT NULL CHECK(char_length(trim(attendee_name)) BETWEEN 2 AND 160),
 phone_number text,
 email text,
 status text NOT NULL DEFAULT 'registered' CHECK(status IN ('registered','attended','cancelled')),
 registered_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS event_member_registration_unique ON app.event_registrations(event_id,member_id) WHERE member_id IS NOT NULL AND status <> 'cancelled';
CREATE INDEX IF NOT EXISTS event_registration_event_idx ON app.event_registrations(event_id,status,created_at);
CREATE TABLE IF NOT EXISTS app.sermons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sermon_number text NOT NULL UNIQUE DEFAULT ('ACC-SM-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 2 AND 180),
 title_sw text,
 preacher text NOT NULL CHECK(char_length(trim(preacher)) BETWEEN 2 AND 160),
 scripture_reference text,
 summary text,
 content text,
 audio_url text,
 video_url text,
 sermon_date date NOT NULL,
 language text NOT NULL DEFAULT 'sw' CHECK(language IN ('sw','en','both')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
 published_at timestamptz,
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sermons_public_idx ON app.sermons(status,sermon_date DESC);
CREATE TABLE IF NOT EXISTS app.media_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 media_number text NOT NULL UNIQUE DEFAULT ('ACC-MD-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 2 AND 180),
 description text,
 category text NOT NULL DEFAULT 'general' CHECK(category IN ('worship','sermons','events','ministries','people','outreach','general')),
 media_type text NOT NULL CHECK(media_type IN ('image','audio','video','document')),
 file_url text NOT NULL CHECK(char_length(trim(file_url)) BETWEEN 1 AND 1000),
 mime_type text,
 file_size_bytes bigint CHECK(file_size_bytes IS NULL OR file_size_bytes >= 0),
 alt_text text,
 is_public boolean NOT NULL DEFAULT false,
 uploaded_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS media_assets_category_idx ON app.media_assets(category,created_at DESC);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['church_events','sermons'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS %I_set_updated_at ON app.%I',t,t);
  EXECUTE format('CREATE TRIGGER %I_set_updated_at BEFORE UPDATE ON app.%I FOR EACH ROW EXECUTE FUNCTION app.set_updated_at()',t,t);
 END LOOP;
END $$;
COMMENT ON TABLE app.church_events IS 'Church calendar and event registration records.';
COMMENT ON TABLE app.event_registrations IS 'Member and guest registrations for church events.';
COMMENT ON TABLE app.sermons IS 'Bilingual sermon archive with publication workflow.';
COMMENT ON TABLE app.media_assets IS 'Categorized church media library and file metadata.';
