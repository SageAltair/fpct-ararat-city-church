-- Additive public identity and operations settings. Existing church values are preserved.
ALTER TABLE app.church_settings
  ADD COLUMN IF NOT EXISTS description_en text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description_sw text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_line text,
  ADD COLUMN IF NOT EXISTS whatsapp_phone text,
  ADD COLUMN IF NOT EXISTS facebook_url text,
  ADD COLUMN IF NOT EXISTS instagram_url text,
  ADD COLUMN IF NOT EXISTS youtube_url text,
  ADD COLUMN IF NOT EXISTS service_schedule_en text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS service_schedule_sw text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS favicon_url text,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Africa/Dar_es_Salaam';

COMMENT ON COLUMN app.church_settings.service_schedule_en IS
  'Administrator-maintained public service schedule. Empty until confirmed by church staff.';
COMMENT ON COLUMN app.church_settings.service_schedule_sw IS
  'Ratiba ya ibada inayohakikiwa na wasimamizi wa kanisa; tupu hadi taarifa zithibitishwe.';
