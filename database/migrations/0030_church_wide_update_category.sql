ALTER TABLE app.announcements
  ADD COLUMN notification_category text NOT NULL DEFAULT 'announcement'
  CHECK (notification_category IN ('announcement','general'));

COMMENT ON COLUMN app.announcements.notification_category IS
  'Controls in-app notification category preference for church-wide messages; ministry-targeted notices remain announcements.';
