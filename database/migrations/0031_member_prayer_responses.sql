ALTER TABLE app.prayer_requests
  ADD COLUMN IF NOT EXISTS member_response text;

COMMENT ON COLUMN app.prayer_requests.member_response IS
  'Pastoral response intentionally written for the requester. Kept separate from confidential internal response_notes.';
