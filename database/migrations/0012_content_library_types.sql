ALTER TABLE app.sermons ADD COLUMN IF NOT EXISTS content_type text NOT NULL DEFAULT 'sermon';
ALTER TABLE app.sermons DROP CONSTRAINT IF EXISTS sermons_content_type_check;
ALTER TABLE app.sermons ADD CONSTRAINT sermons_content_type_check CHECK (content_type IN ('sermon','teaching','article','devotional'));
CREATE INDEX IF NOT EXISTS sermons_public_content_idx ON app.sermons(status,content_type,sermon_date DESC);
COMMENT ON COLUMN app.sermons.content_type IS 'Public content format: sermon, teaching, article, or devotional.';
