-- Normalise whitespace after extracting the Kiswahili half of legacy bilingual publications.
UPDATE app.sermons
SET content = REGEXP_REPLACE(content, '^[[:space:]]+', '')
WHERE language = 'sw'
  AND content ~ '^[[:space:]]+';
