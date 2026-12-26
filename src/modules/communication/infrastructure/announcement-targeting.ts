import { databasePool } from "@/lib/auth";
import type { PoolClient } from "pg";

const memberAnnouncementWhere = "a.status='published' AND (a.publish_at IS NULL OR a.publish_at<=now()) AND (a.expires_at IS NULL OR a.expires_at>now()) AND (a.target_mode='all_members' OR EXISTS (SELECT 1 FROM app.announcement_ministry_targets t JOIN app.ministries ministry ON ministry.id=t.ministry_id AND ministry.status='active' JOIN app.ministry_assignments assignment ON assignment.ministry_id=ministry.id AND assignment.status='active' JOIN app.members member ON member.id=assignment.member_id AND member.auth_user_id=$1 AND member.deleted_at IS NULL AND member.membership_status='active' WHERE t.announcement_id=a.id))";

export async function listMemberAnnouncements(userId: string) {
  return (await databasePool.query(
    "SELECT a.id,a.announcement_number,a.title,a.title_sw,a.body,a.body_sw,a.status,a.target_mode,a.notification_category,a.publish_at,a.expires_at,a.created_at FROM app.announcements a WHERE " + memberAnnouncementWhere + " ORDER BY coalesce(a.publish_at,a.created_at) DESC,a.id DESC LIMIT 200",
    [userId]
  )).rows;
}

export async function listMemberAnnouncementsPage(userId: string, limit: number, offset: number) {
  const [count, page] = await Promise.all([
    databasePool.query("SELECT count(*)::int AS total FROM app.announcements a WHERE " + memberAnnouncementWhere, [userId]),
    databasePool.query(
      "SELECT a.id,a.announcement_number,a.title,a.title_sw,a.body,a.body_sw,a.status,a.target_mode,a.notification_category,a.publish_at,a.expires_at,a.created_at FROM app.announcements a WHERE " + memberAnnouncementWhere + " ORDER BY coalesce(a.publish_at,a.created_at) DESC,a.id DESC LIMIT $2 OFFSET $3",
      [userId, limit, offset]
    )
  ]);
  return { rows: page.rows, total: Number(count.rows[0]?.total ?? 0) };
}

export async function listAnnouncementTargetMinistries() {
  return (await databasePool.query("SELECT id,name,ministry_number FROM app.ministries WHERE status='active' ORDER BY name")).rows as {id:string;name:string;ministry_number:string}[];
}

async function notifyMembers(client: PoolClient, announcement: {id:string;title:string;body:string;target_mode:string;notification_category?:string}, actor: string) {
  if (announcement.target_mode === "selected_ministries") {
    const result = await client.query(
      "INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by) SELECT DISTINCT m.auth_user_id,$1,left($2,1800),'announcement',$3,$4 FROM app.announcement_ministry_targets t JOIN app.ministries ministry ON ministry.id=t.ministry_id AND ministry.status='active' JOIN app.ministry_assignments assignment ON assignment.ministry_id=ministry.id AND assignment.status='active' JOIN app.members m ON m.id=assignment.member_id AND m.auth_user_id IS NOT NULL AND m.deleted_at IS NULL AND m.membership_status='active' LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id WHERE t.announcement_id=$5 AND coalesce(pref.announcements_enabled,true) ON CONFLICT DO NOTHING",
      [announcement.title,announcement.body,"/announcements?announcement="+announcement.id,actor,announcement.id]
    );
    return result.rowCount ?? 0;
  }
  const general = announcement.notification_category === "general";
  const result = await client.query(
    general
      ? "INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by) SELECT m.auth_user_id,$1,left($2,1800),'general',$3,$4 FROM app.members m LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id WHERE m.auth_user_id IS NOT NULL AND m.deleted_at IS NULL AND m.membership_status='active' AND coalesce(pref.church_updates_enabled,true) ON CONFLICT DO NOTHING"
      : "INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by) SELECT m.auth_user_id,$1,left($2,1800),'announcement',$3,$4 FROM app.members m LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id WHERE m.auth_user_id IS NOT NULL AND m.deleted_at IS NULL AND m.membership_status='active' AND coalesce(pref.announcements_enabled,true) ON CONFLICT DO NOTHING",
    [announcement.title,announcement.body,"/announcements?announcement="+announcement.id,actor]
  );
  return result.rowCount ?? 0;
}

export async function createTargetedAnnouncement(values: Record<string,unknown>, actor: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const targetMode = values.targetMode === "selected_ministries" ? "selected_ministries" : "all_members";
    const notificationCategory = targetMode === "all_members" && values.notificationCategory === "general" ? "general" : "announcement";
    const ministryIds = Array.isArray(values.ministryIds)
      ? Array.from(new Set(values.ministryIds.filter((id): id is string => typeof id === "string")))
      : [];
    if (targetMode === "selected_ministries") {
      if (!ministryIds.length) throw new Error("MINISTRY_TARGET_REQUIRED");
      const active = await client.query("SELECT id FROM app.ministries WHERE status='active' AND id=ANY($1::uuid[])",[ministryIds]);
      if (active.rowCount !== ministryIds.length) throw new Error("MINISTRY_TARGET_INVALID");
    }
    const inserted = await client.query(
      "INSERT INTO app.announcements(title,title_sw,body,body_sw,status,publish_at,expires_at,created_by,updated_by,target_mode,notification_category) VALUES($1,$2,$3,$4,$5,CASE WHEN $5='published' THEN coalesce($6::timestamptz,now()) ELSE NULL END,$7,$8,$8,$9,$10) RETURNING *",
      [values.title,values.titleSw||null,values.body,values.bodySw||null,values.status,values.publishAt||null,values.expiresAt||null,actor,targetMode,notificationCategory]
    );
    const announcement = inserted.rows[0];
    if (targetMode === "selected_ministries") {
      await client.query("INSERT INTO app.announcement_ministry_targets(announcement_id,ministry_id) SELECT $1,id FROM app.ministries WHERE id=ANY($2::uuid[]) AND status='active'",[announcement.id,ministryIds]);
    }
    const recipientCount = values.status === "published" ? await notifyMembers(client,announcement,actor) : 0;
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'announcement.created','announcement',$2,$3::jsonb)",
      [actor,announcement.id,JSON.stringify({status:values.status,target_mode:targetMode,notification_category:notificationCategory,ministry_ids:targetMode === "selected_ministries" ? ministryIds : [],recipient_count:recipientCount})]
    );
    await client.query("COMMIT");
    return {...announcement,recipient_count:recipientCount};
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
