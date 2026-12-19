-- Preserve the member link when a converted visitor is subsequently archived.
ALTER TABLE app.visitors DROP CONSTRAINT visitors_conversion_requires_member_link;
ALTER TABLE app.visitors
  ADD CONSTRAINT visitors_conversion_requires_member_link
  CHECK (
    (status <> 'converted' OR converted_member_id IS NOT NULL)
    AND (converted_member_id IS NULL OR status IN ('converted', 'archived'))
  ) NOT VALID;
ALTER TABLE app.visitors VALIDATE CONSTRAINT visitors_conversion_requires_member_link;
