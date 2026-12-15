-- Split legacy bilingual publications into independent Kiswahili and English records.
DO $$
DECLARE
  item record;
  english_body text;
  swahili_body text;
  english_summary text;
  swahili_summary text;
  english_title text;
  swahili_title text;
BEGIN
  FOR item IN
    SELECT *
    FROM app.sermons
    WHERE language = 'both'
      AND content LIKE '%ENGLISH%'
      AND content LIKE '%KISWAHILI%'
  LOOP
    english_title := item.title;
    swahili_title := COALESCE(NULLIF(BTRIM(item.title_sw), ''), item.title);

    english_body := BTRIM(REGEXP_REPLACE(
      SPLIT_PART(item.content, E'\n\nKISWAHILI\n\n', 1),
      '^ENGLISH[[:space:]]*', ''
    ));
    swahili_body := BTRIM(SPLIT_PART(item.content, E'\n\nKISWAHILI\n\n', 2));

    english_summary := BTRIM(REGEXP_REPLACE(
      SPLIT_PART(COALESCE(item.summary, ''), ' SW: ', 1),
      '^EN: ', ''
    ));
    swahili_summary := BTRIM(SPLIT_PART(COALESCE(item.summary, ''), ' SW: ', 2));

    INSERT INTO app.sermons (
      title, title_sw, preacher, scripture_reference, summary, content,
      audio_url, video_url, sermon_date, language, status, published_at,
      created_by, updated_by, content_type
    ) VALUES (
      english_title, NULL, item.preacher, item.scripture_reference,
      NULLIF(english_summary, ''), NULLIF(english_body, ''),
      item.audio_url, item.video_url, item.sermon_date, 'en', item.status,
      item.published_at, item.created_by, item.updated_by, item.content_type
    );

    UPDATE app.sermons
    SET title = swahili_title,
        title_sw = NULL,
        summary = NULLIF(swahili_summary, ''),
        content = NULLIF(swahili_body, ''),
        language = 'sw',
        updated_by = item.updated_by
    WHERE id = item.id;
  END LOOP;
END $$;

ALTER TABLE app.sermons DROP CONSTRAINT IF EXISTS sermons_language_check;
ALTER TABLE app.sermons
  ADD CONSTRAINT sermons_language_check CHECK (language IN ('sw', 'en'));

COMMENT ON COLUMN app.sermons.language IS 'One language per publication: sw (Kiswahili) or en (English).';
