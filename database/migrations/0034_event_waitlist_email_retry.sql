ALTER TABLE app.event_waitlist
  ADD COLUMN email_delivery_attempts integer NOT NULL DEFAULT 0
    CHECK (email_delivery_attempts >= 0);
