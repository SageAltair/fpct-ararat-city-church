ALTER TABLE app.announcements
  ADD COLUMN target_mode text NOT NULL DEFAULT 'all_members'
  CHECK (target_mode IN ('all_members','selected_ministries'));

CREATE TABLE app.announcement_ministry_targets (
  announcement_id uuid NOT NULL REFERENCES app.announcements(id) ON DELETE CASCADE,
  ministry_id uuid NOT NULL REFERENCES app.ministries(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, ministry_id)
);

CREATE INDEX announcement_ministry_targets_ministry_idx
  ON app.announcement_ministry_targets(ministry_id, announcement_id);

GRANT SELECT, INSERT, DELETE ON app.announcement_ministry_targets TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE ON app.announcements TO fpct_local_app;

COMMENT ON COLUMN app.announcements.target_mode IS 'all_members preserves church-wide linked-account delivery; selected_ministries limits visibility and notification delivery to active ministry assignments.';
COMMENT ON TABLE app.announcement_ministry_targets IS 'Selected ministry audience for private church announcements.';
