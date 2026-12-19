ALTER TABLE app.notifications
  DROP CONSTRAINT IF EXISTS notifications_notification_type_check;

ALTER TABLE app.notifications
  ADD CONSTRAINT notifications_notification_type_check
  CHECK (notification_type IN ('announcement','event','ministry','general'));
