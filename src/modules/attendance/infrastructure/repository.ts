import { databasePool } from "@/lib/auth";
export type AttendanceSession={id:string;session_number:string;title:string;session_type:string;session_date:string;start_time:string|null;end_time:string|null;venue:string;notes:string|null;status:string;created_at:string;attendance_count:number;qr_checkin_available:boolean};
function dateOnly(value:string|Date):string {if(value instanceof Date)return [value.getFullYear(),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");return String(value).slice(0,10)}
const EXPIRE_STALE_SESSIONS_SQL = `WITH expired AS (UPDATE app.attendance_sessions SET status='closed' WHERE status='open' AND ($1::uuid IS NULL OR id=$1::uuid) AND session_date + COALESCE(end_time,TIME '23:59:59') + CASE WHEN end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END < (now() AT TIME ZONE 'Africa/Dar_es_Salaam') RETURNING id,end_time) INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) SELECT NULL,'attendance.session_auto_closed','attendance_session',id::text,jsonb_build_object('reason','scheduled_window_elapsed','grace_minutes',CASE WHEN end_time IS NULL THEN 0 ELSE 120 END) FROM expired`;
async function expireStaleAttendanceSessions(sessionId?:string){await databasePool.query(EXPIRE_STALE_SESSIONS_SQL,[sessionId??null])}
export async function listAttendanceSessions(search=""):Promise<AttendanceSession[]>{
 await expireStaleAttendanceSessions();
 const result=await databasePool.query(`SELECT s.id,s.session_number,s.title,s.session_type,s.session_date,s.start_time,s.end_time,s.venue,s.notes,s.status,s.created_at,count(r.id)::int AS attendance_count,(s.status='open' AND s.session_date+COALESCE(s.start_time,TIME '00:00') <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam') AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam') <= s.session_date+COALESCE(s.end_time,TIME '23:59:59')+CASE WHEN s.end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END) AS qr_checkin_available FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE ($1='' OR s.title ILIKE '%'||$1||'%' OR s.session_number ILIKE '%'||$1||'%') GROUP BY s.id ORDER BY s.session_date DESC,s.created_at DESC LIMIT 200`,[search.trim()]);
 return result.rows.map(row=>({...row,session_date:dateOnly(row.session_date)}));
}
export async function listAttendanceSessionsPage(search="",requestedPage=1,requestedPageSize=25){
 await expireStaleAttendanceSessions();
 const normalizedSearch=search.trim();
 const count=await databasePool.query(`SELECT count(*)::int AS total FROM app.attendance_sessions s WHERE ($1='' OR s.title ILIKE '%'||$1||'%' OR s.session_number ILIKE '%'||$1||'%')`,[normalizedSearch]);
 const total=Number(count.rows[0]?.total??0);
 const pageSize=Math.max(1,Math.min(100,Math.floor(requestedPageSize)||25));
 const totalPages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(Math.max(1,Math.floor(requestedPage)||1),totalPages);
 const result=await databasePool.query(`SELECT s.id,s.session_number,s.title,s.session_type,s.session_date,s.start_time,s.end_time,s.venue,s.notes,s.status,s.created_at,count(r.id)::int AS attendance_count,(s.status='open' AND s.session_date+COALESCE(s.start_time,TIME '00:00') <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam') AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam') <= s.session_date+COALESCE(s.end_time,TIME '23:59:59')+CASE WHEN s.end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END) AS qr_checkin_available FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE ($1='' OR s.title ILIKE '%'||$1||'%' OR s.session_number ILIKE '%'||$1||'%') GROUP BY s.id ORDER BY s.session_date DESC,s.created_at DESC,s.id DESC LIMIT $2 OFFSET $3`,[normalizedSearch,pageSize,(page-1)*pageSize]);
 return {sessions:result.rows.map(row=>({...row,session_date:dateOnly(row.session_date)})) as AttendanceSession[],total,page,pageSize,totalPages};
}
export async function getAttendanceSession(id:string){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return null;
 await expireStaleAttendanceSessions(id);
 const result=await databasePool.query(`SELECT s.id,s.session_number,s.title,s.session_type,s.session_date,s.start_time,s.end_time,s.venue,s.notes,s.status,s.created_at,count(r.id)::int AS attendance_count,(s.status='open' AND s.session_date+COALESCE(s.start_time,TIME '00:00') <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam') AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam') <= s.session_date+COALESCE(s.end_time,TIME '23:59:59')+CASE WHEN s.end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END) AS qr_checkin_available FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE s.id=$1 GROUP BY s.id LIMIT 1`,[id]);
 return result.rows[0]?{...result.rows[0],session_date:dateOnly(result.rows[0].session_date)}:null;
}

export async function canManageAttendanceSession(id:string,userId:string){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return false;
 const result=await databasePool.query(`SELECT 1 FROM app.attendance_sessions s
  JOIN app.ministry_activities activity ON activity.id=s.ministry_activity_id AND activity.status<>'cancelled'
  JOIN app.ministries ministry ON ministry.id=activity.ministry_id AND ministry.status='active'
  JOIN app.ministry_assignments assignment ON assignment.ministry_id=ministry.id AND assignment.status='active'
    AND assignment.assignment_role IN ('leader','assistant_leader')
  JOIN app.members member ON member.id=assignment.member_id AND member.auth_user_id=$2
    AND member.membership_status='active' AND member.deleted_at IS NULL
  WHERE s.id=$1 LIMIT 1`,[id,userId]);
 return Boolean(result.rowCount);
}
export async function createAttendanceSession(input:{title:string;sessionType:string;sessionDate:string;startTime?:string;endTime?:string;venue?:string;notes?:string},actorId:string){
 const client=await databasePool.connect();try{await client.query("BEGIN");
 const result=await client.query(`INSERT INTO app.attendance_sessions(title,session_type,session_date,start_time,end_time,venue,notes,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING *`,[input.title.trim(),input.sessionType,input.sessionDate,input.startTime||null,input.endTime||null,input.venue?.trim()||"FPCT Ararat City Church, Singida",input.notes?.trim()||null,actorId]);
 const s=result.rows[0];await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'attendance.session_created','attendance_session',$2,$3::jsonb)",[actorId,s.id,JSON.stringify({session_number:s.session_number,session_type:s.session_type,session_date:dateOnly(s.session_date)})]);await client.query("COMMIT");return {...s,session_date:dateOnly(s.session_date),attendance_count:0};
 }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
}
export async function listAttendanceRecords(sessionId:string,includeVisitorDetails=true,maxRows?:number){
 const result=await databasePool.query(`SELECT r.id,r.member_id,r.visitor_id,r.attendee_name,r.checked_in_at,r.check_in_method,CASE WHEN r.visitor_id IS NOT NULL AND NOT $2::boolean THEN 'Visitor' ELSE coalesce(nullif(trim(concat_ws(' ',m.first_name,m.middle_name,m.last_name)),''),nullif(trim(v.first_name||' '||v.last_name),''),r.attendee_name) END AS name,CASE WHEN r.visitor_id IS NOT NULL AND NOT $2::boolean THEN NULL ELSE coalesce(m.member_number,v.visitor_number) END AS reference,CASE WHEN r.member_id IS NOT NULL THEN 'member' WHEN r.visitor_id IS NOT NULL THEN 'visitor' ELSE 'guest' END AS attendee_type FROM app.attendance_records r LEFT JOIN app.members m ON m.id=r.member_id LEFT JOIN app.visitors v ON v.id=r.visitor_id WHERE r.session_id=$1 ORDER BY r.checked_in_at DESC LIMIT $3`,[sessionId,includeVisitorDetails,maxRows??2147483647]);return result.rows;
}
export async function getMemberLinkedToUser(userId:string){const result=await databasePool.query("SELECT id,member_number,first_name,middle_name,last_name,preferred_locale FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active' LIMIT 1",[userId]);return result.rows[0]??null}
export async function getMemberSessionCheckin(memberId:string,sessionId:string){const result=await databasePool.query("SELECT id,checked_in_at,check_in_method FROM app.attendance_records WHERE member_id=$1 AND session_id=$2 LIMIT 1",[memberId,sessionId]);return result.rows[0]??null}
export async function recordAttendance(input:{sessionId:string;memberId?:string;visitorId?:string;attendeeName?:string;method?:"manual"|"qr"|"import"},actorId:string){
 const client=await databasePool.connect();try{await client.query("BEGIN");
 const expired=await client.query(EXPIRE_STALE_SESSIONS_SQL,[input.sessionId]);if(expired.rowCount){await client.query("COMMIT");await client.query("BEGIN");}
 const session=await client.query("SELECT status,(status='open' AND session_date+COALESCE(start_time,TIME '00:00') <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam') AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam') <= session_date+COALESCE(end_time,TIME '23:59:59')+CASE WHEN end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END) AS qr_checkin_available FROM app.attendance_sessions WHERE id=$1 FOR UPDATE",[input.sessionId]);if(!session.rowCount)throw Object.assign(new Error("Attendance session not found."),{code:"SESSION_NOT_FOUND"});if(session.rows[0].status!=="open")throw Object.assign(new Error("This attendance session is closed."),{code:"SESSION_CLOSED"});if(input.method==="qr"&&!session.rows[0].qr_checkin_available)throw Object.assign(new Error("QR check-in is available only during the scheduled session window."),{code:"QR_CHECKIN_NOT_AVAILABLE"});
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
  databasePool.query(`SELECT to_char(date_trunc('month',s.session_date),'YYYY-MM') AS month,count(DISTINCT s.id)::int AS sessions,count(r.id)::int AS total_checkins,count(r.member_id)::int AS member_checkins,count(r.visitor_id)::int AS visitor_checkins,count(*) FILTER(WHERE r.attendee_name IS NOT NULL)::int AS guest_checkins FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE s.session_date BETWEEN (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date-INTERVAL '11 months' AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND s.status<>'cancelled' GROUP BY date_trunc('month',s.session_date) ORDER BY date_trunc('month',s.session_date)`),
  databasePool.query(`SELECT m.id,m.member_number,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS name,count(r.id)::int AS attended FROM app.members m JOIN app.attendance_records r ON r.member_id=m.id JOIN app.attendance_sessions s ON s.id=r.session_id WHERE m.deleted_at IS NULL AND s.session_date BETWEEN (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date-INTERVAL '90 days' AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND s.status<>'cancelled' GROUP BY m.id ORDER BY attended DESC,name ASC LIMIT 20`),
  databasePool.query(`SELECT count(DISTINCT s.id)::int AS sessions,count(r.id)::int AS checkins,count(DISTINCT r.member_id)::int AS unique_members,count(DISTINCT r.visitor_id)::int AS unique_visitors,count(r.visitor_id)::int AS visitor_checkins,count(*) FILTER(WHERE r.attendee_name IS NOT NULL)::int AS guest_checkins FROM app.attendance_sessions s LEFT JOIN app.attendance_records r ON r.session_id=s.id WHERE s.session_date BETWEEN (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date-INTERVAL '90 days' AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND s.status<>'cancelled'`)
 ]);
 return {monthly:monthly.rows,topMembers:topMembers.rows,totals:totals.rows[0]};
}

export async function getMemberAttendanceHistoryPage(memberId:string, requestedPage=1, pageSize=25){
 const safePageSize=Math.min(100,Math.max(1,Math.floor(pageSize)||25));
 const countResult=await databasePool.query("SELECT count(*)::int AS total,(SELECT s.session_date FROM app.attendance_records latest JOIN app.attendance_sessions s ON s.id=latest.session_id WHERE latest.member_id=$1 AND s.status<>'cancelled' ORDER BY s.session_date DESC,latest.checked_in_at DESC,latest.id DESC LIMIT 1) AS latest_session_date FROM app.attendance_records r JOIN app.attendance_sessions s ON s.id=r.session_id WHERE r.member_id=$1 AND s.status<>'cancelled'",[memberId]);
 const total=countResult.rows[0]?.total??0;
 const totalPages=Math.max(1,Math.ceil(total/safePageSize));
 const page=Math.min(totalPages,Math.max(1,Math.floor(requestedPage)||1));
 const result=await databasePool.query(`SELECT r.id,s.id AS session_id,s.session_number,s.title,s.session_type,s.session_date,s.venue,r.checked_in_at,r.check_in_method FROM app.attendance_records r JOIN app.attendance_sessions s ON s.id=r.session_id WHERE r.member_id=$1 AND s.status<>'cancelled' ORDER BY s.session_date DESC,r.checked_in_at DESC,r.id DESC LIMIT $2 OFFSET $3`,[memberId,safePageSize,(page-1)*safePageSize]);
 return {items:result.rows.map(row=>({...row,session_date:dateOnly(row.session_date)})),total,latestSessionDate:countResult.rows[0]?.latest_session_date?dateOnly(countResult.rows[0].latest_session_date):null,page,pageSize:safePageSize,totalPages};
}
export async function getMemberAttendanceHistory(memberId:string){
 const result=await databasePool.query(`SELECT r.id,s.id AS session_id,s.session_number,s.title,s.session_type,s.session_date,s.venue,r.checked_in_at,r.check_in_method FROM app.attendance_records r JOIN app.attendance_sessions s ON s.id=r.session_id WHERE r.member_id=$1 AND s.status<>'cancelled' ORDER BY s.session_date DESC,r.checked_in_at DESC LIMIT 100`,[memberId]);
 return result.rows.map(row=>({...row,session_date:dateOnly(row.session_date)}));
}

export async function listDashboardAttendanceQueue(limit = 5) {
  const result = await databasePool.query(`
    SELECT s.id, s.session_number, s.title, s.session_type,
      to_char(s.session_date, 'YYYY-MM-DD') AS session_date,
      s.start_time, s.status, count(r.id)::int AS attendance_count
    FROM app.attendance_sessions s
    LEFT JOIN app.attendance_records r ON r.session_id = s.id
    WHERE s.status = 'open'
      AND s.session_date >= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
    GROUP BY s.id
    ORDER BY s.session_date ASC, s.start_time ASC NULLS LAST, s.created_at ASC
    LIMIT $1
  `, [limit]);
  return result.rows;
}
