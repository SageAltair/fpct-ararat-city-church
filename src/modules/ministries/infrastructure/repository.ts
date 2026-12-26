import { databasePool } from "@/lib/auth";
export type Ministry = {id:string;ministry_number:string;name:string;description:string|null;ministry_type:string;status:string;meeting_schedule:string|null;created_at:string;member_count:number;leader_name:string|null;activity_count:number};
export async function listMinistries(search="",leaderUserId?:string) {
 const r=await databasePool.query(`SELECT m.*,count(DISTINCT a.id) FILTER(WHERE a.status='active' AND EXISTS(SELECT 1 FROM app.members active_member WHERE active_member.id=a.member_id AND active_member.deleted_at IS NULL AND active_member.membership_status='active'))::int AS member_count,
 (SELECT concat_ws(' ',p.first_name,p.middle_name,p.last_name) FROM app.ministry_assignments x JOIN app.members p ON p.id=x.member_id WHERE x.ministry_id=m.id AND x.status='active' AND x.assignment_role='leader' AND p.membership_status='active' AND p.deleted_at IS NULL LIMIT 1) AS leader_name,
 (SELECT count(*)::int FROM app.ministry_activities ac WHERE ac.ministry_id=m.id) AS activity_count
 FROM app.ministries m LEFT JOIN app.ministry_assignments a ON a.ministry_id=m.id WHERE m.status<>'archived' AND ($1='' OR m.name ILIKE '%'||$1||'%' OR m.ministry_number ILIKE '%'||$1||'%') AND ($2::text IS NULL OR EXISTS(SELECT 1 FROM app.ministry_assignments mine JOIN app.members me ON me.id=mine.member_id WHERE mine.ministry_id=m.id AND me.auth_user_id=$2 AND mine.status='active' AND mine.assignment_role IN ('leader','assistant_leader') AND me.deleted_at IS NULL AND me.membership_status='active')) GROUP BY m.id ORDER BY CASE m.status WHEN 'active' THEN 0 ELSE 1 END,m.name LIMIT 200`,[search.trim(),leaderUserId??null]);
 return r.rows as Ministry[];
}
export async function listMinistriesPage(search="",leaderUserId?:string,requestedPage=1) {
 const pageSize=24;
 const normalizedSearch=search.trim().slice(0,100);
 const filters="m.status<>'archived' AND ($1='' OR m.name ILIKE '%'||$1||'%' OR m.ministry_number ILIKE '%'||$1||'%') AND ($2::text IS NULL OR EXISTS(SELECT 1 FROM app.ministry_assignments mine JOIN app.members me ON me.id=mine.member_id WHERE mine.ministry_id=m.id AND me.auth_user_id=$2 AND mine.status='active' AND mine.assignment_role IN ('leader','assistant_leader') AND me.deleted_at IS NULL AND me.membership_status='active'))";
 const count=await databasePool.query("SELECT count(*)::int AS total FROM app.ministries m WHERE "+filters,[normalizedSearch,leaderUserId??null]);
 const total=Number(count.rows[0]?.total??0);
 const totalPages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(totalPages,Math.max(1,Number.isInteger(requestedPage)?requestedPage:1));
 const result=await databasePool.query(`SELECT m.*,count(DISTINCT a.id) FILTER(WHERE a.status='active' AND EXISTS(SELECT 1 FROM app.members active_member WHERE active_member.id=a.member_id AND active_member.deleted_at IS NULL AND active_member.membership_status='active'))::int AS member_count,
 (SELECT concat_ws(' ',p.first_name,p.middle_name,p.last_name) FROM app.ministry_assignments x JOIN app.members p ON p.id=x.member_id WHERE x.ministry_id=m.id AND x.status='active' AND x.assignment_role='leader' AND p.membership_status='active' AND p.deleted_at IS NULL LIMIT 1) AS leader_name,
 (SELECT count(*)::int FROM app.ministry_activities ac WHERE ac.ministry_id=m.id) AS activity_count
 FROM app.ministries m LEFT JOIN app.ministry_assignments a ON a.ministry_id=m.id WHERE ${filters} GROUP BY m.id ORDER BY CASE m.status WHEN 'active' THEN 0 ELSE 1 END,m.name,m.id LIMIT $3 OFFSET $4`,[normalizedSearch,leaderUserId??null,pageSize,(page-1)*pageSize]);
 return {items:result.rows as Ministry[],page,pageSize,total,totalPages};
}
export async function getMinistryDashboardSummary(leaderUserId?:string) {
 const r=await databasePool.query(`
  WITH visible_ministries AS (
   SELECT m.id,m.status FROM app.ministries m
   WHERE m.status<>'archived' AND ($1::text IS NULL OR EXISTS (
    SELECT 1 FROM app.ministry_assignments mine
    JOIN app.members me ON me.id=mine.member_id
    WHERE mine.ministry_id=m.id AND me.auth_user_id=$1 AND mine.status='active'
      AND mine.assignment_role IN ('leader','assistant_leader')
      AND me.deleted_at IS NULL AND me.membership_status='active'
   ))
  )
  SELECT
   count(*) FILTER (WHERE vm.status='active')::int AS active_ministries,
   (SELECT count(DISTINCT a.member_id)::int
    FROM app.ministry_assignments a
    JOIN visible_ministries vm2 ON vm2.id=a.ministry_id AND vm2.status='active'
    JOIN app.members member ON member.id=a.member_id
    WHERE a.status='active' AND member.deleted_at IS NULL AND member.membership_status='active') AS serving_members,
   (SELECT count(*)::int FROM app.ministry_activities activity
    JOIN visible_ministries vm3 ON vm3.id=activity.ministry_id) AS activities_recorded
  FROM visible_ministries vm
 `,[leaderUserId??null]);
 return r.rows[0] as {active_ministries:number;serving_members:number;activities_recorded:number};
}

export async function getMinistry(id:string) {
 const r=await databasePool.query("SELECT * FROM app.ministries WHERE id=$1 AND status<>'archived'",[id]);return r.rows[0]??null;
}
export async function getMinistryDetails(id:string,requestedActivityPage=1) {
 const activityPageSize=20;
 const activityCount=await databasePool.query("SELECT count(*)::int AS total FROM app.ministry_activities WHERE ministry_id=$1",[id]);
 const activityTotal=Number(activityCount.rows[0]?.total??0);
 const activityTotalPages=Math.max(1,Math.ceil(activityTotal/activityPageSize));
 const activityPage=Math.min(activityTotalPages,Math.max(1,Math.floor(requestedActivityPage)||1));
 const [assignments,activities,summary]=await Promise.all([
  databasePool.query("SELECT a.id,a.assignment_role,to_char(a.start_date,'YYYY-MM-DD') AS start_date,a.status,a.notes,m.id AS member_id,m.member_number,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name,m.phone_number,COALESCE(p.participation_count,0)::int AS participation_count,p.last_participated_at FROM app.ministry_assignments a JOIN app.members m ON m.id=a.member_id AND m.deleted_at IS NULL AND m.membership_status='active' LEFT JOIN LATERAL (SELECT count(*)::int AS participation_count,max(s.session_date) AS last_participated_at FROM app.attendance_records r JOIN app.attendance_sessions s ON s.id=r.session_id JOIN app.ministry_activities ma ON ma.id=s.ministry_activity_id WHERE ma.ministry_id=a.ministry_id AND ma.status='completed' AND r.member_id=m.id AND s.status<>'cancelled') p ON true WHERE a.ministry_id=$1 AND a.status='active' ORDER BY CASE a.assignment_role WHEN 'leader' THEN 0 WHEN 'assistant_leader' THEN 1 ELSE 2 END,member_name",[id]),
  databasePool.query("SELECT a.*,s.id AS attendance_session_id,s.session_number,s.status AS attendance_session_status,CASE WHEN a.status='cancelled' OR s.status='cancelled' THEN 0 WHEN s.id IS NULL AND a.status='completed' THEN a.attendance_count WHEN s.id IS NULL THEN 0 ELSE (SELECT count(*)::int FROM app.attendance_records ar WHERE ar.session_id=s.id) END AS attendance_count FROM app.ministry_activities a LEFT JOIN app.attendance_sessions s ON s.ministry_activity_id=a.id WHERE a.ministry_id=$1 ORDER BY a.activity_date DESC,a.created_at DESC,a.id DESC LIMIT $2 OFFSET $3",[id,activityPageSize,(activityPage-1)*activityPageSize]),
  databasePool.query("SELECT count(DISTINCT a.id)::int AS activity_count,count(DISTINCT a.id) FILTER(WHERE a.status='completed')::int AS completed_activities,COALESCE(sum(CASE WHEN a.status='cancelled' OR s.status='cancelled' THEN 0 WHEN s.id IS NULL AND a.status='completed' THEN a.attendance_count WHEN s.id IS NULL THEN 0 ELSE (SELECT count(*) FROM app.attendance_records ar WHERE ar.session_id=s.id) END),0)::int AS total_checkins,(SELECT count(DISTINCT ar.member_id)::int FROM app.attendance_records ar JOIN app.attendance_sessions ats ON ats.id=ar.session_id JOIN app.ministry_activities ma ON ma.id=ats.ministry_activity_id WHERE ma.ministry_id=$1 AND ma.status='completed' AND ats.status<>'cancelled') AS unique_member_participants,max(a.activity_date) AS last_activity FROM app.ministry_activities a LEFT JOIN app.attendance_sessions s ON s.ministry_activity_id=a.id WHERE a.ministry_id=$1",[id])
 ]);
 return {assignments:assignments.rows,activities:activities.rows,activityPagination:{page:activityPage,pageSize:activityPageSize,total:activityTotal,totalPages:activityTotalPages},summary:summary.rows[0]};
}
export async function listAssignableMembers(search="") {
 const r=await databasePool.query(`SELECT id,member_number,concat_ws(' ',first_name,middle_name,last_name) AS name FROM app.members WHERE deleted_at IS NULL AND membership_status='active' AND ($1='' OR first_name ILIKE '%'||$1||'%' OR last_name ILIKE '%'||$1||'%' OR member_number ILIKE '%'||$1||'%') ORDER BY first_name,last_name LIMIT 300`,[search.trim()]);return r.rows;
}
export async function createMinistry(v:{name:string;description?:string;ministryType:string;meetingSchedule?:string},actor:string) {
 const c=await databasePool.connect();try{await c.query("BEGIN");const r=await c.query("INSERT INTO app.ministries(name,description,ministry_type,meeting_schedule,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5) RETURNING *",[v.name.trim(),v.description||null,v.ministryType,v.meetingSchedule||null,actor]);await audit(actor,"ministry.created",r.rows[0].id,{name:v.name},c);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e}finally{c.release()}
}
async function audit(actor:string,action:string,id:string,metadata:object={},client?:import("pg").PoolClient) {await (client??databasePool).query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'ministry',$3,$4::jsonb)",[actor,action,id,JSON.stringify(metadata)]);}
export async function updateMinistry(id:string,v:Record<string,string>,actor:string) {
 const c=await databasePool.connect();try{await c.query("BEGIN");const r=await c.query("UPDATE app.ministries SET name=$2,description=$3,ministry_type=$4,meeting_schedule=$5,status=$6,updated_by=$7 WHERE id=$1 AND status<>'archived' RETURNING *",[id,v.name.trim(),v.description||null,v.ministryType,v.meetingSchedule||null,v.status,actor]);if(!r.rowCount){await c.query("ROLLBACK");return null}await audit(actor,"ministry.updated",id,{status:v.status},c);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e}finally{c.release()}
}
export async function assignMember(id:string,memberId:string,role:string,actor:string) {
 const c=await databasePool.connect();try{await c.query("BEGIN");const m=await c.query("SELECT id FROM app.ministries WHERE id=$1 AND status='active' FOR UPDATE",[id]);if(!m.rowCount)throw new Error("MINISTRY_NOT_FOUND");
 const p=await c.query("SELECT id FROM app.members WHERE id=$1 AND deleted_at IS NULL AND membership_status='active'",[memberId]);if(!p.rowCount)throw new Error("MEMBER_NOT_ACTIVE");
 if(role==="leader")await c.query("UPDATE app.ministry_assignments SET status='ended',end_date=CURRENT_DATE WHERE ministry_id=$1 AND status='active' AND assignment_role='leader'",[id]);
 const r=await c.query("INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,assigned_by) VALUES($1,$2,$3,$4) RETURNING *",[id,memberId,role,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.member_assigned','ministry',$2,$3::jsonb)",[actor,id,JSON.stringify({member_id:memberId,role})]);await c.query("COMMIT");return r.rows[0];
 }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
}
export async function endAssignment(id:string,actor:string,ministryId:string) {
 const client=await databasePool.connect();
 try {
  await client.query("BEGIN");
  const ministry=await client.query("SELECT id FROM app.ministries WHERE id=$1 FOR UPDATE",[ministryId]);
  if(!ministry.rowCount){await client.query("COMMIT");return false;}
  const assignment=await client.query("SELECT member_id FROM app.ministry_assignments WHERE id=$1 AND ministry_id=$2 AND status='active' FOR UPDATE",[id,ministryId]);
  if(!assignment.rowCount){await client.query("COMMIT");return false;}
  await client.query("UPDATE app.ministry_assignments SET status='ended',end_date=CURRENT_DATE WHERE id=$1 AND ministry_id=$2 AND status='active'",[id,ministryId]);
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.assignment_ended','ministry',$2,$3::jsonb)",[actor,ministryId,JSON.stringify({member_id:assignment.rows[0].member_id})]);
  await client.query("COMMIT");
  return true;
 } catch(error) {
  await client.query("ROLLBACK");
  throw error;
 } finally {
  client.release();
 }
}
export async function createActivity(id:string,v:Record<string,string|number>,actor:string) {
 const client=await databasePool.connect();
 try {
  await client.query("BEGIN");
  const inserted=await client.query(
   "INSERT INTO app.ministry_activities(ministry_id,title,activity_type,activity_date,location,description,attendance_count,outcome,status,created_by,updated_by) SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10 FROM app.ministries WHERE id=$1 AND status='active' RETURNING *",
   [id,v.title,v.activityType,v.activityDate,v.location||null,v.description||null,v.attendanceCount||0,v.outcome||null,v.status,actor]
  );
  if(!inserted.rowCount)throw new Error("MINISTRY_NOT_FOUND");
  const activity=inserted.rows[0];
  let recipientCount=0;
  if(activity.status==="planned") {
   const notices=await client.query(
    `INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by)
     SELECT DISTINCT m.auth_user_id,concat(ministry.name, ': ', $1),
       concat('New planned activity: ',to_char($2::date,'DD Mon YYYY')),
       'ministry','/member/ministries',$3
     FROM app.ministry_assignments assignment
     JOIN app.ministries ministry ON ministry.id=assignment.ministry_id AND ministry.status='active'
     JOIN app.members m ON m.id=assignment.member_id AND m.auth_user_id IS NOT NULL
       AND m.deleted_at IS NULL AND m.membership_status='active'
     LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id
     WHERE assignment.ministry_id=$4 AND assignment.status='active'
       AND assignment.assignment_role IN ('leader','assistant_leader','secretary','treasurer','member')
       AND $2::date>=CURRENT_DATE AND coalesce(pref.ministry_updates_enabled,true)`,
    [activity.title,activity.activity_date,actor,id]
   );
   recipientCount=notices.rowCount??0;
  }
  await client.query(
   "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.activity_created','ministry',$2,$3::jsonb)",
   [actor,id,JSON.stringify({title:v.title,status:v.status,notification_recipient_count:recipientCount})]
  );
  await client.query("COMMIT");
  return activity;
 } catch(error) { await client.query("ROLLBACK"); throw error; }
 finally { client.release(); }
}
export async function createActivityAttendanceSession(ministryId:string,activityId:string,actor:string) {
 const client=await databasePool.connect();
 try {
  await client.query("BEGIN");
  const activity=await client.query("SELECT a.id,a.title,a.activity_type,a.activity_date,a.location,a.description,a.status,m.name AS ministry_name FROM app.ministry_activities a JOIN app.ministries m ON m.id=a.ministry_id WHERE a.id=$1 AND a.ministry_id=$2 AND m.status='active' FOR UPDATE OF a",[activityId,ministryId]);
  if(!activity.rowCount)throw new Error("ACTIVITY_NOT_FOUND");
  if(activity.rows[0].status==="cancelled")throw new Error("ACTIVITY_CANCELLED");
  const existing=await client.query("SELECT id,session_number,status FROM app.attendance_sessions WHERE ministry_activity_id=$1",[activityId]);
  if(existing.rowCount){await client.query("COMMIT");return existing.rows[0]}
  const a=activity.rows[0];
  const created=await client.query("INSERT INTO app.attendance_sessions(title,session_type,session_date,venue,notes,ministry_activity_id,created_by,updated_by) VALUES($1,'ministry_meeting',$2,$3,$4,$5,$6,$6) RETURNING id,session_number,status",[a.title,a.activity_date,a.location||"FPCT Ararat City Church, Singida",[a.ministry_name,a.description].filter(Boolean).join(" ? ")||null,activityId,actor]);
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.activity_attendance_created','ministry',$2,$3::jsonb)",[actor,ministryId,JSON.stringify({activity_id:activityId,attendance_session_id:created.rows[0].id})]);
  await client.query("COMMIT");return created.rows[0];
 } catch(e) {await client.query("ROLLBACK");throw e} finally {client.release()}
}

export async function updateActivity(id:string,ministryId:string,v:Record<string,string|number>,actor:string) {
 const client=await databasePool.connect();
 try {
  await client.query("BEGIN");
  const previous=await client.query(
   "SELECT a.status FROM app.ministry_activities a JOIN app.ministries m ON m.id=a.ministry_id WHERE a.id=$1 AND a.ministry_id=$2 AND m.status='active' FOR UPDATE OF a",
   [id,ministryId]
  );
  if(!previous.rowCount){await client.query("ROLLBACK");return false;}
  const updated=await client.query(
   "UPDATE app.ministry_activities SET title=$3,activity_type=$4,activity_date=$5,location=$6,description=$7,attendance_count=$8,outcome=$9,status=$10,updated_by=$11 WHERE id=$1 AND ministry_id=$2 RETURNING *",
   [id,ministryId,v.title,v.activityType,v.activityDate,v.location||null,v.description||null,v.attendanceCount||0,v.outcome||null,v.status,actor]
  );
  const activity=updated.rows[0];
  if(previous.rows[0].status==="cancelled"&&activity.status!=="cancelled") {
   throw Object.assign(new Error("Cancelled activities cannot be reopened. Create a new activity instead."),{code:"ACTIVITY_CANCELLED"});
  }
  let cancelledAttendanceSessionId:string|null=null;
  if(activity.status==="cancelled") {
   const cancelledSession=await client.query(
    "UPDATE app.attendance_sessions SET status='cancelled',updated_by=$2 WHERE ministry_activity_id=$1 AND status<>'cancelled' RETURNING id",
    [id,actor]
   );
   cancelledAttendanceSessionId=cancelledSession.rows[0]?.id??null;
  }
  const newlyPlanned=previous.rows[0].status!=="planned"&&activity.status==="planned";
  let recipientCount=0;
  if(newlyPlanned) {
   const notices=await client.query(
    "INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by) SELECT DISTINCT m.auth_user_id,concat(ministry.name, ': ', $1),concat('New planned activity: ',to_char($2::date,'DD Mon YYYY')),'ministry','/member/ministries',$3 FROM app.ministry_assignments assignment JOIN app.ministries ministry ON ministry.id=assignment.ministry_id AND ministry.status='active' JOIN app.members m ON m.id=assignment.member_id AND m.auth_user_id IS NOT NULL AND m.deleted_at IS NULL AND m.membership_status='active' LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id WHERE assignment.ministry_id=$4 AND assignment.status='active' AND assignment.assignment_role IN ('leader','assistant_leader','secretary','treasurer','member') AND $2::date>=CURRENT_DATE AND coalesce(pref.ministry_updates_enabled,true)",
    [activity.title,activity.activity_date,actor,ministryId]
   );
   recipientCount=notices.rowCount??0;
  }
  await client.query(
   "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.activity_updated','ministry',$2,$3::jsonb)",
   [actor,ministryId,JSON.stringify({activity_id:id,status:activity.status,notification_recipient_count:recipientCount,cancelled_attendance_session_id:cancelledAttendanceSessionId})]
  );
  await client.query("COMMIT");
  return true;
 } catch(error) {await client.query("ROLLBACK");throw error}
 finally {client.release()}
}

export async function canManageMinistry(ministryId:string,userId:string) {
 const r=await databasePool.query(`SELECT 1 FROM app.ministry_assignments a JOIN app.members m ON m.id=a.member_id WHERE a.ministry_id=$1 AND m.auth_user_id=$2 AND a.status='active' AND a.assignment_role IN ('leader','assistant_leader') AND m.deleted_at IS NULL AND m.membership_status='active' LIMIT 1`,[ministryId,userId]);
 return Boolean(r.rowCount);
}


export async function getMyMinistries(userId:string) {
 const r=await databasePool.query(`
  SELECT m.id,m.name,m.description,m.ministry_type,m.meeting_schedule,
   a.assignment_role,to_char(a.start_date,'YYYY-MM-DD') AS start_date,
   (SELECT count(*)::int FROM app.ministry_activities ac WHERE ac.ministry_id=m.id AND ac.status<>'cancelled') AS activity_count,
   (SELECT count(*)::int
    FROM app.attendance_records ar
    JOIN app.attendance_sessions ats ON ats.id=ar.session_id
    JOIN app.ministry_activities ma ON ma.id=ats.ministry_activity_id
    WHERE ar.member_id=me.id AND ma.ministry_id=m.id AND ma.status='completed' AND ats.status<>'cancelled') AS participation_count,
   COALESCE((
    SELECT json_agg(activity ORDER BY activity.activity_date DESC)
    FROM (
     SELECT ac.id,ac.title,ac.activity_type,to_char(ac.activity_date,'YYYY-MM-DD') AS activity_date,ac.location,ac.status
     FROM app.ministry_activities ac
     WHERE ac.ministry_id=m.id AND ac.status<>'cancelled'
     ORDER BY ac.activity_date DESC,ac.created_at DESC
     LIMIT 5
    ) activity
   ),'[]'::json) AS recent_activities
  FROM app.members me
  JOIN app.ministry_assignments a ON a.member_id=me.id AND a.status='active'
  JOIN app.ministries m ON m.id=a.ministry_id AND m.status='active'
  WHERE me.auth_user_id=$1 AND me.deleted_at IS NULL AND me.membership_status='active'
  ORDER BY m.name
 `,[userId]);
 return r.rows;
}
