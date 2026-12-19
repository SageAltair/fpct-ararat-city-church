CREATE TABLE app.member_notification_preferences (
  user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
  announcements_enabled boolean NOT NULL DEFAULT true,
  ministry_updates_enabled boolean NOT NULL DEFAULT true,
  events_enabled boolean NOT NULL DEFAULT true,
  church_updates_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON app.member_notification_preferences TO fpct_local_app;

COMMENT ON TABLE app.member_notification_preferences IS
  'Per-account in-app notification category preferences. Defaults preserve existing delivery behavior; email campaign consent remains separate.';
