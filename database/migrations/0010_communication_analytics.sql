CREATE SEQUENCE IF NOT EXISTS app.announcement_number_seq START 1;
CREATE SEQUENCE IF NOT EXISTS app.email_campaign_number_seq START 1;

CREATE TABLE IF NOT EXISTS app.announcements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 announcement_number text NOT NULL UNIQUE DEFAULT ('ACC-AN-'||lpad(nextval('app.announcement_number_seq')::text,6,'0')),
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 3 AND 180),
 title_sw text,
 body text NOT NULL CHECK(char_length(trim(body)) BETWEEN 5 AND 12000),
 body_sw text,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
 publish_at timestamptz,
 expires_at timestamptz,
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(expires_at IS NULL OR publish_at IS NULL OR expires_at>publish_at)
);
CREATE SEQUENCE IF NOT EXISTS app.announcement_number_seq START 1;
CREATE INDEX IF NOT EXISTS announcements_public_idx ON app.announcements(status,publish_at DESC,created_at DESC);
DROP TRIGGER IF EXISTS announcements_set_updated_at ON app.announcements;
CREATE TRIGGER announcements_set_updated_at BEFORE UPDATE ON app.announcements FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TABLE IF NOT EXISTS app.email_campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_number text NOT NULL UNIQUE DEFAULT ('ACC-EM-'||lpad(nextval('app.email_campaign_number_seq')::text,6,'0')),
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 3 AND 180),
 subject text NOT NULL CHECK(char_length(trim(subject)) BETWEEN 3 AND 200),
 body text NOT NULL CHECK(char_length(trim(body)) BETWEEN 5 AND 20000),
 audience text NOT NULL DEFAULT 'all_members' CHECK(audience IN ('all_members')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','queued','sent','cancelled')),
 scheduled_at timestamptz,
 sent_at timestamptz,
 recipient_count integer NOT NULL DEFAULT 0 CHECK(recipient_count>=0),
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE SEQUENCE IF NOT EXISTS app.email_campaign_number_seq START 1;
CREATE INDEX IF NOT EXISTS email_campaigns_status_idx ON app.email_campaigns(status,created_at DESC);
DROP TRIGGER IF EXISTS email_campaigns_set_updated_at ON app.email_campaigns;
CREATE TRIGGER email_campaigns_set_updated_at BEFORE UPDATE ON app.email_campaigns FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TABLE IF NOT EXISTS app.notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recipient_user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 2 AND 180),
 body text NOT NULL CHECK(char_length(trim(body)) BETWEEN 1 AND 2000),
 notification_type text NOT NULL DEFAULT 'announcement' CHECK(notification_type IN ('announcement','event','general')),
 link_url text,
 read_at timestamptz,
 created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_inbox_idx ON app.notifications(recipient_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON app.notifications(recipient_user_id) WHERE read_at IS NULL;

GRANT SELECT,INSERT,UPDATE ON app.announcements,app.email_campaigns,app.notifications TO fpct_local_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA app TO fpct_local_app;
COMMENT ON TABLE app.email_campaigns IS 'Email campaign drafts and queue metadata. Delivery requires a configured provider and is intentionally not simulated.';
COMMENT ON TABLE app.notifications IS 'Private in-app notifications addressed to authenticated users.';
