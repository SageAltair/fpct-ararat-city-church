ALTER TABLE app.visitors
  ADD COLUMN IF NOT EXISTS contact_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS contact_consent_by text REFERENCES public."user"(id) ON DELETE SET NULL;

COMMENT ON COLUMN app.visitors.contact_consent_at IS
  'Timestamp when the visitor granted permission for follow-up contact.';
COMMENT ON COLUMN app.visitors.contact_consent_by IS
  'Authenticated staff member who recorded the visitor contact permission.';
