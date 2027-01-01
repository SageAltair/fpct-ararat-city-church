-- Allow the church's private document library to store the supported office and text formats.
-- Public publishing remains guarded by the media rights attestation in the upload API.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RETURN;
  END IF;

  UPDATE storage.buckets AS bucket
  SET allowed_mime_types = ARRAY(
    SELECT DISTINCT mime_type
    FROM unnest(
      COALESCE(bucket.allowed_mime_types, ARRAY[]::text[])
      || ARRAY[
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain'
      ]::text[]
    ) AS mime_type
    ORDER BY mime_type
  )
  WHERE bucket.id IN ('fpct-private-documents', 'fpct-public-media')
    AND bucket.allowed_mime_types IS NOT NULL;
END;
$$;
