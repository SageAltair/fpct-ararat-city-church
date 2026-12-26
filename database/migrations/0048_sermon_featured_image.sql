-- Optional featured image for church publications.
-- The image itself remains in the existing media storage system; this column stores its public media URL.
ALTER TABLE app.sermons
  ADD COLUMN IF NOT EXISTS featured_image_url text;

ALTER TABLE app.sermons
  ADD CONSTRAINT sermons_featured_image_url_https_or_local_check
  CHECK (
    featured_image_url IS NULL
    OR featured_image_url ~ '^https://'
    OR featured_image_url ~ '^/api/public/media/files/[A-Za-z0-9._-]+$'
  );
