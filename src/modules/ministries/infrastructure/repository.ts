import { databasePool } from "@/lib/auth";
export type Ministry = {id:string;ministry_number:string;name:string;description:string|null;ministry_type:string;status:string;meeting_schedule:string|null;created_at:string;member_count:number;leader_name:string|null;activity_count:number};
export async function listMinistries(search="",leaderUserId?:string) {
 const r=await databasePool.query(`SELECT m.*,count(DISTINCT a.id) FILTER(WHERE a.status='active')::int AS member_count,
 (SELECT concat_ws(' ',p.first_name,p.middle_name,p.last_name) FROM app.ministry_assignments x JOIN app.members p ON p.id=x.member_id WHERE x.ministry_id=m.id AND x.status='active' AND x.assignment_role='leader' LIMIT 1) AS leader_name,
 (SELECT count(*)::int FROM app.ministry_activities ac WHERE ac.ministry_id=m.id) AS activity_count
 FROM app.ministries m LEFT JOIN app.ministry_assignments a ON a.ministry_id=m.id WHERE m.status<>'archived' AND ($1='' OR m.name ILIKE '%'||$1||'%' OR m.ministry_number ILIKE '%'||$1||'%') AND ($2::text IS NULL OR EXISTS(SELECT 1 FROM app.ministry_assignments mine JOIN app.members me ON me.id=mine.member_id WHERE mine.ministry_id=m.id AND me.auth_user_id=$2 AND mine.status='active' AND mine.assignment_role IN ('leader','assistant_leader') AND me.deleted_at IS NULL)) GROUP BY m.id ORDER BY CASE m.status WHEN 'active' THEN 0 ELSE 1 END,m.name LIMIT 200`,[search.trim(),leaderUserId??null]);
 return r.rows as Ministry[];
}
export async function getMinistry(id:string) {
 const r=await databasePool.query("SELECT * FROM app.ministries WHERE id=$1 AND status<>'archived'",[id]);return r.rows[0]??null;
}
export async function getMinistryDetails(id:string) {
 const [assignments,activities]=await Promise.all([
 databasePool.query(`SELECT a.id,a.assignment_role,a.start_date,a.status,a.notes,m.id AS member_id,m.member_number,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name,m.phone_number FROM app.ministry_assignments a JOIN app.members m ON m.id=a.member_id WHERE a.ministry_id=$1 AND a.status='active' ORDER BY CASE a.assignment_role WHEN 'leader' THEN 0 WHEN 'assistant_leader' THEN 1 ELSE 2 END,member_name`,[id]),
 databasePool.query("SELECT * FROM app.ministry_activities WHERE ministry_id=$1 ORDER BY activity_date DESC,created_at DESC LIMIT 100",[id])
 ]);return {assignments:assignments.rows,activities:activities.rows};
}
export async function listAssignableMembers(search="") {
 const r=await databasePool.query(`SELECT id,member_number,concat_ws(' ',first_name,middle_name,last_name) AS name FROM app.members WHERE deleted_at IS NULL AND membership_status='active' AND ($1='' OR first_name ILIKE '%'||$1||'%' OR last_name ILIKE '%'||$1||'%' OR member_number ILIKE '%'||$1||'%') ORDER BY first_name,last_name LIMIT 300`,[search.trim()]);return r.rows;
}
export async function createMinistry(v:{name:string;description?:string;ministryType:string;meetingSchedule?:string},actor:string) {
 const r=await databasePool.query("INSERT INTO app.ministries(name,description,ministry_type,meeting_schedule,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5) RETURNING *",[v.name.trim(),v.description||null,v.ministryType,v.meetingSchedule||null,actor]);
 await audit(actor,"ministry.created",r.rows[0].id,{name:v.name});return r.rows[0];
}
async function audit(actor:string,action:string,id:string,metadata:object={}) {await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'ministry',$3,$4::jsonb)",[actor,action,id,JSON.stringify(metadata)]);}
export async function updateMinistry(id:string,v:Record<string,string>,actor:string) {
 const r=await databasePool.query("UPDATE app.ministries SET name=$2,description=$3,ministry_type=$4,meeting_schedule=$5,status=$6,updated_by=$7 WHERE id=$1 AND status<>'archived' RETURNING *",[id,v.name.trim(),v.description||null,v.ministryType,v.meetingSchedule||null,v.status,actor]);if(!r.rowCount)return null;await audit(actor,"ministry.updated",id,{status:v.status});return r.rows[0];
}
export async function assignMember(id:string,memberId:string,role:string,actor:string) {
 const c=await databasePool.connect();try{await c.query("BEGIN");const m=await c.query("SELECT id FROM app.ministries WHERE id=$1 AND status='active' FOR UPDATE",[id]);if(!m.rowCount)throw new Error("MINISTRY_NOT_FOUND");
 const p=await c.query("SELECT id FROM app.members WHERE id=$1 AND deleted_at IS NULL AND membership_status='active'",[memberId]);if(!p.rowCount)throw new Error("MEMBER_NOT_ACTIVE");
 if(role==="leader")await c.query("UPDATE app.ministry_assignments SET status='ended',end_date=CURRENT_DATE WHERE ministry_id=$1 AND status='active' AND assignment_role='leader'",[id]);
 const r=await c.query("INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,assigned_by) VALUES($1,$2,$3,$4) RETURNING *",[id,memberId,role,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.member_assigned','ministry',$2,$3::jsonb)",[actor,id,JSON.stringify({member_id:memberId,role})]);await c.query("COMMIT");return r.rows[0];
 }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
}
export async function endAssignment(id:string,actor:string,ministryId:string) {const r=await databasePool.query("UPDATE app.ministry_assignments SET status='ended',end_date=CURRENT_DATE WHERE id=$1 AND ministry_id=$2 AND status='active' RETURNING ministry_id,member_id",[id,ministryId]);if(!r.rowCount)return false;await audit(actor,"ministry.assignment_ended",r.rows[0].ministry_id,{member_id:r.rows[0].member_id});return true;}
export async function createActivity(id:string,v:Record<string,string|number>,actor:string) {const r=await databasePool.query("INSERT INTO app.ministry_activities(ministry_id,title,activity_type,activity_date,location,description,attendance_count,outcome,status,created_by,updated_by) SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10 FROM app.ministries WHERE id=$1 AND status='active' RETURNING *",[id,v.title,v.activityType,v.activityDate,v.location||null,v.description||null,v.attendanceCount||0,v.outcome||null,v.status,actor]);if(!r.rowCount)throw new Error("MINISTRY_NOT_FOUND");await audit(actor,"ministry.activity_created",id,{title:v.title,status:v.status});return r.rows[0];}
export async function updateActivity(id:string,v:Record<string,string|number>,actor:string) {const r=await databasePool.query("UPDATE app.ministry_activities SET title=$2,activity_type=$3,activity_date=$4,location=$5,description=$6,attendance_count=$7,outcome=$8,status=$9,updated_by=$10 WHERE id=$1 RETURNING ministry_id",[id,v.title,v.activityType,v.activityDate,v.location||null,v.description||null,v.attendanceCount||0,v.outcome||null,v.status,actor]);if(!r.rowCount)return false;await audit(actor,"ministry.activity_updated",r.rows[0].ministry_id,{activity_id:id,status:v.status});return true;}

export async function canManageMinistry(ministryId:string,userId:string) {
 const r=await databasePool.query(`SELECT 1 FROM app.ministry_assignments a JOIN app.members m ON m.id=a.member_id WHERE a.ministry_id=$1 AND m.auth_user_id=$2 AND a.status='active' AND a.assignment_role IN ('leader','assistant_leader') AND m.deleted_at IS NULL LIMIT 1`,[ministryId,userId]);
 return Boolean(r.rowCount);
}
