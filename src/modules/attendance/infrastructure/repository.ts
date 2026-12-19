import { databasePool } from "@/lib/auth";
export type AttendanceSession={id:string;session_number:string;title:string;session_type:string;session_date:string;start_time:string|null;end_time:string|null;venue:string;notes:string|null;status:string;created_at:string;attendance_count:number};
function dateOnly(value:string|Date):string {if(value instanceof Date)return [value.getFullYear(),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");return String(value).slice(0,10)}
export async function listAttendanceSessions(search=""):Promise<AttendanceSession[]>{
 const result=await databasePool.query(`SELECT s.id,s.session_number,s.title,s.session_type,s.session_date,s.start_time,s.end_time,s.venue,s.notes,s.status,s.created_at,count(r.id)::int AS attendance_count FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE ($1='' OR s.title ILIKE '%'||$1||'%' OR s.session_number ILIKE '%'||$1||'%') GROUP BY s.id ORDER BY s.session_date DESC,s.created_at DESC LIMIT 200`,[search.trim()]);
 return result.rows.map(row=>({...row,session_date:dateOnly(row.session_date)}));
}
export async function getAttendanceSession(id:string){
 const result=await databasePool.query(`SELECT s.id,s.session_number,s.title,s.session_type,s.session_date,s.start_time,s.end_time,s.venue,s.notes,s.status,s.created_at,count(r.id)::int AS attendance_count FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE s.id=$1 GROUP BY s.id LIMIT 1`,[id]);
 return result.rows[0]?{...result.rows[0],session_date:dateOnly(result.rows[0].session_date)}:null;
}
export async function createAttendanceSession(input:{title:string;sessionType:string;sessionDate:string;startTime?:string;endTime?:string;venue?:string;notes?:string},actorId:string){
 const client=await databasePool.connect();try{await client.query("BEGIN");
 const result=await client.query(`INSERT INTO app.attendance_sessions(title,session_type,session_date,start_time,end_time,venue,notes,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING *`,[input.title.trim(),input.sessionType,input.sessionDate,input.startTime||null,input.endTime||null,input.venue?.trim()||"FPCT Ararat City Church, Singida",input.notes?.trim()||null,actorId]);
 const s=result.rows[0];await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'attendance.session_created','attendance_session',$2,$3::jsonb)",[actorId,s.id,JSON.stringify({session_number:s.session_number,session_type:s.session_type,session_date:dateOnly(s.session_date)})]);await client.query("COMMIT");return {...s,session_date:dateOnly(s.session_date),attendance_count:0};
 }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
}
export async function listAttendanceRecords(sessionId:string,includeVisitorDetails=true){
 const result=await databasePool.query(`SELECT r.id,r.member_id,r.visitor_id,r.attendee_name,r.checked_in_at,r.check_in_method,CASE WHEN r.visitor_id IS NOT NULL AND NOT $2::boolean THEN 'Visitor' ELSE coalesce(nullif(trim(concat_ws(' ',m.first_name,m.middle_name,m.last_name)),''),nullif(trim(v.first_name||' '||v.last_name),''),r.attendee_name) END AS name,CASE WHEN r.visitor_id IS NOT NULL AND NOT $2::boolean THEN NULL ELSE coalesce(m.member_number,v.visitor_number) END AS reference,CASE WHEN r.member_id IS NOT NULL THEN 'member' WHEN r.visitor_id IS NOT NULL THEN 'visitor' ELSE 'guest' END AS attendee_type FROM app.attendance_records r LEFT JOIN app.members m ON m.id=r.member_id LEFT JOIN app.visitors v ON v.id=r.visitor_id WHERE r.session_id=$1 ORDER BY r.checked_in_at DESC`,[sessionId,includeVisitorDetails]);return result.rows;
}
export async function getMemberLinkedToUser(userId:string){const result=await databasePool.query("SELECT id,member_number,first_name,middle_name,last_name,preferred_locale FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active' LIMIT 1",[userId]);return result.rows[0]??null}
export async function getMemberSessionCheckin(memberId:string,sessionId:string){const result=await databasePool.query("SELECT id,checked_in_at,check_in_method FROM app.attendance_records WHERE member_id=$1 AND session_id=$2 LIMIT 1",[memberId,sessionId]);return result.rows[0]??null}
export async function recordAttendance(input:{sessionId:string;memberId?:string;visitorId?:string;attendeeName?:string;method?:"manual"|"qr"|"import"},actorId:string){
 const client=await databasePool.connect();try{await client.query("BEGIN");
 const session=await client.query("SELECT status FROM app.attendance_sessions WHERE id=$1 FOR UPDATE",[input.sessionId]);if(!session.rowCount)throw Object.assign(new Error("Attendance session not found."),{code:"SESSION_NOT_FOUND"});if(session.rows[0].status!=="open")throw Object.assign(new Error("This attendance session is closed."),{code:"SESSION_CLOSED"});
 const method=input.method??"manual";let result;if(input.memberId)result=await client.query("INSERT INTO app.attendance_records(session_id,member_id,check_in_method,recorded_by) SELECT $1,id,$4,$3 FROM app.members WHERE id=$2 AND deleted_at IS NULL RETURNING id,checked_in_at,check_in_method",[input.sessionId,input.memberId,actorId,method]);else if(input.visitorId)result=await client.query("INSERT INTO app.attendance_records(session_id,visitor_id,check_in_method,recorded_by) SELECT $1,id,$4,$3 FROM app.visitors WHERE id=$2 AND archived_at IS NULL RETURNING id,checked_in_at,check_in_method",[input.sessionId,input.visitorId,actorId,method]);else result=await client.query("INSERT INTO app.attendance_records(session_id,attendee_name,check_in_method,recorded_by) VALUES($1,$2,$4,$3) RETURNING id,checked_in_at,check_in_method",[input.sessionId,input.attendeeName?.trim(),actorId,method]);
 if(!result.rowCount)throw Object.assign(new Error("The selected member or visitor could not be found."),{code:"ATTENDEE_NOT_FOUND"});
 await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'attendance.recorded','attendance_session',$2,$3::jsonb)",[actorId,input.sessionId,JSON.stringify({record_id:result.rows[0].id,attendee_type:input.memberId?"member":input.visitorId?"visitor":"guest",check_in_method:method})]);await client.query("COMMIT");return result.rows[0];
 }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
}
export async function closeAttendanceSession(id:string,actorId:string){
 const client=await databasePool.connect();try{await client.query("BEGIN");const result=await client.query("UPDATE app.attendance_sessions SET status='closed',updated_by=$2 WHERE id=$1 AND status='open' RETURNING id",[id,actorId]);if(!result.rowCount)throw Object.assign(new Error("Session not found or already closed."),{code:"SESSION_NOT_OPEN"});await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id) VALUES($1,'attendance.session_closed','attendance_session',$2)",[actorId,id]);await client.query("COMMIT");return true}catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
}

export async function getAttendanceReport(){
 const [monthly,topMembers,totals]=await Promise.all([
  databasePool.query(`SELECT to_char(date_trunc('month',s.session_date),'YYYY-MM') AS month,count(DISTINCT s.id)::int AS sessions,count(r.id)::int AS total_checkins,count(r.member_id)::int AS member_checkins,count(r.visitor_id)::int AS visitor_checkins,count(*) FILTER(WHERE r.attendee_name IS NOT NULL)::int AS guest_checkins FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE s.session_date>=CURRENT_DATE-INTERVAL '11 months' AND s.status<>'cancelled' GROUP BY date_trunc('month',s.session_date) ORDER BY date_trunc('month',s.session_date)`),
  databasePool.query(`SELECT m.id,m.member_number,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS name,count(r.id)::int AS attended FROM app.members m JOIN app.attendance_records r ON r.member_id=m.id JOIN app.attendance_sessions s ON s.id=r.session_id WHERE m.deleted_at IS NULL AND s.session_date>=CURRENT_DATE-INTERVAL '90 days' AND s.status<>'cancelled' GROUP BY m.id ORDER BY attended DESC,name ASC LIMIT 20`),
  databasePool.query(`SELECT count(DISTINCT s.id)::int AS sessions,count(r.id)::int AS checkins,count(DISTINCT r.member_id)::int AS unique_members,count(DISTINCT r.visitor_id)::int AS unique_visitors,count(*) FILTER(WHERE r.attendee_name IS NOT NULL)::int AS guest_checkins FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE s.session_date>=CURRENT_DATE-INTERVAL '90 days' AND s.status<>'cancelled'`)
 ]);
 return {monthly:monthly.rows,topMembers:topMembers.rows,totals:totals.rows[0]};
}

export async function getMemberAttendanceHistory(memberId:string){
 const result=await databasePool.query(`SELECT r.id,s.id AS session_id,s.session_number,s.title,s.session_type,s.session_date,s.venue,r.checked_in_at,r.check_in_method FROM app.attendance_records r JOIN app.attendance_sessions s ON s.id=r.session_id WHERE r.member_id=$1 AND s.status<>'cancelled' ORDER BY s.session_date DESC,r.checked_in_at DESC LIMIT 100`,[memberId]);
 return result.rows.map(row=>({...row,session_date:dateOnly(row.session_date)}));
}
