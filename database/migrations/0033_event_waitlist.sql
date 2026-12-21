-- Event waitlist with FIFO offers and a 24-hour confirmation window.
CREATE TABLE app.event_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES app.church_events(id) ON DELETE RESTRICT,
  member_id uuid REFERENCES app.members(id) ON DELETE SET NULL,
  attendee_name text NOT NULL CHECK (char_length(trim(attendee_name)) BETWEEN 2 AND 160),
  phone_number text,
  email text,
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting','offered','confirmed','expired','cancelled')),
  queue_position bigint GENERATED ALWAYS AS IDENTITY,
  offer_token_hash text,
  offered_at timestamptz,
  offer_expires_at timestamptz,
  email_delivery_status text NOT NULL DEFAULT 'pending'
    CHECK (email_delivery_status IN ('pending','sent','failed','not_applicable')),
  email_delivery_error text,
  created_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'offered' AND offered_at IS NOT NULL AND offer_expires_at IS NOT NULL)
      OR status <> 'offered')
);
CREATE INDEX event_waitlist_fifo_idx
  ON app.event_waitlist(event_id, queue_position)
  WHERE status = 'waiting';
CREATE INDEX event_waitlist_offer_expiry_idx
  ON app.event_waitlist(event_id, offer_expires_at)
  WHERE status = 'offered';
CREATE UNIQUE INDEX event_waitlist_member_active_unique
  ON app.event_waitlist(event_id, member_id)
  WHERE member_id IS NOT NULL AND status IN ('waiting','offered');
CREATE UNIQUE INDEX event_waitlist_token_hash_unique
  ON app.event_waitlist(offer_token_hash)
  WHERE offer_token_hash IS NOT NULL;
CREATE TRIGGER event_waitlist_set_updated_at
  BEFORE UPDATE ON app.event_waitlist
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
ALTER TABLE app.event_waitlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY fpct_server_runtime_access ON app.event_waitlist
  FOR ALL TO fpct_local_app USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE ON app.event_waitlist TO fpct_local_app;
COMMENT ON TABLE app.event_waitlist IS
  'FIFO event waitlist. An offered place is held for 24 hours and counts against event capacity until confirmed or expired.';
