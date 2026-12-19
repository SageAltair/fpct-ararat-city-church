import { databasePool } from "@/lib/auth";
export type MemberNotificationPreferences = {
  announcements_enabled: boolean;
  ministry_updates_enabled: boolean;
  events_enabled: boolean;
  church_updates_enabled: boolean;
};

const defaultNotificationPreferences: MemberNotificationPreferences = {
  announcements_enabled: true,
  ministry_updates_enabled: true,
  events_enabled: true,
  church_updates_enabled: true,
};

export async function getMyNotificationPreferences(userId: string): Promise<MemberNotificationPreferences> {
  const result = await databasePool.query(
    "SELECT announcements_enabled,ministry_updates_enabled,events_enabled,church_updates_enabled FROM app.member_notification_preferences WHERE user_id=$1",
    [userId],
  );
  return result.rows[0] ?? defaultNotificationPreferences;
}

export async function saveMyNotificationPreferences(
  userId: string,
  preferences: MemberNotificationPreferences,
): Promise<MemberNotificationPreferences> {
  const result = await databasePool.query(
    "INSERT INTO app.member_notification_preferences(user_id,announcements_enabled,ministry_updates_enabled,events_enabled,church_updates_enabled,updated_at) VALUES($1,$2,$3,$4,$5,now()) ON CONFLICT(user_id) DO UPDATE SET announcements_enabled=EXCLUDED.announcements_enabled,ministry_updates_enabled=EXCLUDED.ministry_updates_enabled,events_enabled=EXCLUDED.events_enabled,church_updates_enabled=EXCLUDED.church_updates_enabled,updated_at=now() RETURNING announcements_enabled,ministry_updates_enabled,events_enabled,church_updates_enabled",
    [userId,preferences.announcements_enabled,preferences.ministry_updates_enabled,preferences.events_enabled,preferences.church_updates_enabled],
  );
  return result.rows[0];
}
