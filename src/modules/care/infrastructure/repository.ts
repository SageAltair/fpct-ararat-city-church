import {databasePool} from "@/lib/auth";
export async function getLinkedCareMember(userId:string){const r=await databasePool.query("SELECT id,concat_ws(' ',first_name,middle_name,last_name) AS name,member_number FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1",[userId]);return r.rows[0]??null}
export async function listPrayerRequests(userId?:string,confidentiality?:string){const r=await databasePool.query(`SELECT p.id,p.request_number,p.requester_name,p.subject,p.request_text,p.confidentiality,p.status,CASE WHEN $1::text IS NULL THEN p.response_notes ELSE NULL END AS response_notes,p.member_response,p.created_at,p.closed_at,p.member_id,p.submitted_by,CASE WHEN $1::text IS NULL THEN p.assigned_to ELSE NULL END AS assigned_to,CASE WHEN $1::text IS NULL THEN u.name ELSE NULL END AS assigned_name,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name FROM app.prayer_requests p LEFT JOIN public."user" u ON u.id=p.assigned_to LEFT JOIN app.members m ON m.id=p.member_id WHERE ($1::text IS NULL OR p.submitted_by=$1) AND ($2::text IS NULL OR p.confidentiality=$2) ORDER BY CASE p.status WHEN 'open' THEN 0 WHEN 'praying' THEN 1 WHEN 'answered' THEN 2 ELSE 3 END,p.created_at DESC LIMIT 300`,[userId??null,confidentiality??null]);return r.rows}
export async function listPrayerRequestsPage(userId?:string,confidentiality?:string,requestedPage=1){
 const pageSize=20;
 const count=await databasePool.query(
  "SELECT count(*)::int AS total FROM app.prayer_requests p WHERE ($1::text IS NULL OR p.submitted_by=$1) AND ($2::text IS NULL OR p.confidentiality=$2)",
  [userId??null,confidentiality??null],
 );
 const total=Number(count.rows[0]?.total??0);
 const totalPages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(totalPages,Math.max(1,Number.isFinite(requestedPage)?Math.floor(requestedPage):1));
 const result=await databasePool.query(
  `SELECT p.id,p.request_number,p.requester_name,p.subject,p.request_text,p.confidentiality,p.status,
   CASE WHEN $1::text IS NULL THEN p.response_notes ELSE NULL END AS response_notes,
   p.member_response,p.created_at,p.closed_at,p.member_id,p.submitted_by,
   CASE WHEN $1::text IS NULL THEN p.assigned_to ELSE NULL END AS assigned_to,
   CASE WHEN $1::text IS NULL THEN u.name ELSE NULL END AS assigned_name,
   concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name
   FROM app.prayer_requests p
   LEFT JOIN public."user" u ON u.id=p.assigned_to
   LEFT JOIN app.members m ON m.id=p.member_id
   WHERE ($1::text IS NULL OR p.submitted_by=$1) AND ($2::text IS NULL OR p.confidentiality=$2)
   ORDER BY CASE p.status WHEN 'open' THEN 0 WHEN 'praying' THEN 1 WHEN 'answered' THEN 2 ELSE 3 END,p.created_at DESC,p.id DESC
   LIMIT $3 OFFSET $4`,
  [userId??null,confidentiality??null,pageSize,(page-1)*pageSize],
 );
 return {items:result.rows,total,page,pageSize,totalPages};
}

export async function getMyPrayerRequestsPage(userId:string,requestedPage=1,pageSize=25) {
 const size=Math.min(100,Math.max(1,Math.floor(pageSize)||25));
 const count=await databasePool.query("SELECT count(*)::int AS total FROM app.prayer_requests WHERE submitted_by=$1",[userId]);
 const total=Number(count.rows[0]?.total??0);
 const totalPages=Math.max(1,Math.ceil(total/size));
 const page=Math.min(totalPages,Math.max(1,Math.floor(requestedPage)||1));
 const result=await databasePool.query(
  `SELECT id,request_number,subject,request_text,confidentiality,status,member_response,created_at
   FROM app.prayer_requests
   WHERE submitted_by=$1
   ORDER BY created_at DESC,id DESC
   LIMIT $2 OFFSET $3`,
  [userId,size,(page-1)*size],
 );
 return {items:result.rows,total,page,totalPages};
}

export async function createPrayerRequest(input:{subject:string;requestText:string;confidentiality:string;requesterName?:string},userId:string){
 const c=await databasePool.connect();
 try{
  await c.query('BEGIN');
  const member=await c.query("SELECT id,concat_ws(' ',first_name,middle_name,last_name) AS name FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1",[userId]);
  const name=input.requesterName?.trim()||member.rows[0]?.name;
  if(!name)throw new Error('REQUESTER_NAME_REQUIRED');
  const r=await c.query('INSERT INTO app.prayer_requests(member_id,submitted_by,requester_name,subject,request_text,confidentiality) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,request_number,status,created_at',[member.rows[0]?.id??null,userId,name,input.subject.trim(),input.requestText.trim(),input.confidentiality]);
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'prayer_request.created','prayer_request',$2,$3::jsonb)",[userId,r.rows[0].id,JSON.stringify({confidentiality:input.confidentiality})]);
  await c.query('COMMIT');return r.rows[0];
 }catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}
}
export async function updatePrayerRequest(id:string,input:{status:string;assignedTo?:string|null;responseNotes?:string;memberResponse?:string;confidentialityScope?:string|null},actor:string){
 const c=await databasePool.connect();
 try{
  await c.query('BEGIN');
  const current=await c.query('SELECT id,status,assigned_to,confidentiality FROM app.prayer_requests WHERE id=$1 AND ($2::text IS NULL OR confidentiality=$2) FOR UPDATE',[id,input.confidentialityScope??null]);
  if(!current.rowCount){await c.query('ROLLBACK');return null;}
  const old=current.rows[0];
  const r=await c.query("UPDATE app.prayer_requests SET status=$2,assigned_to=CASE WHEN $3::boolean THEN $4 ELSE assigned_to END,response_notes=CASE WHEN $5::boolean THEN $6 ELSE response_notes END,member_response=CASE WHEN $7::boolean THEN $8 ELSE member_response END,closed_at=CASE WHEN $2='closed' THEN COALESCE(closed_at,now()) ELSE NULL END WHERE id=$1 RETURNING id,request_number,status",[id,input.status,input.assignedTo!==undefined,input.assignedTo??null,input.responseNotes!==undefined,input.responseNotes??null,input.memberResponse!==undefined,input.memberResponse??null]);
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'prayer_request.updated','prayer_request',$2,$3::jsonb)",[actor,id,JSON.stringify({previous_status:old.status,status:input.status,assignment_changed:input.assignedTo!==undefined,response_notes_changed:input.responseNotes!==undefined,member_response_changed:input.memberResponse!==undefined})]);
  await c.query('COMMIT');return r.rows[0];
 }catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}
}
export async function listCareStaff(){const r=await databasePool.query(`SELECT id,name,role FROM public."user" WHERE role IN ('super_admin','pastor') ORDER BY name`);return r.rows}
export async function isCareStaff(userId:string){const r=await databasePool.query(`SELECT 1 FROM public."user" WHERE id=$1 AND role IN ('super_admin','pastor') LIMIT 1`,[userId]);return Boolean(r.rowCount)}
export async function listCareMembers(){const r=await databasePool.query("SELECT id,member_number,concat_ws(' ',first_name,middle_name,last_name) AS name FROM app.members WHERE deleted_at IS NULL AND membership_status='active' ORDER BY first_name,last_name LIMIT 500");return r.rows}
export async function listPastoralCases(actorUserId:string){const r=await databasePool.query(`SELECT c.id,c.case_number,c.member_id,c.assigned_to,c.case_type,c.priority,c.status,c.summary,to_char(c.due_date,'YYYY-MM-DD') AS due_date,c.created_at,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name,m.member_number,u.name AS assigned_name,coalesce(n.notes,'[]'::json) AS notes FROM app.pastoral_cases c JOIN app.members m ON m.id=c.member_id LEFT JOIN public."user" u ON u.id=c.assigned_to LEFT JOIN LATERAL (SELECT json_agg(json_build_object('id',x.id,'note',x.note,'visibility',x.visibility,'created_at',x.created_at,'created_by_name',nu.name) ORDER BY x.created_at DESC) AS notes FROM app.pastoral_case_notes x LEFT JOIN public."user" nu ON nu.id=x.created_by WHERE x.case_id=c.id AND (x.visibility='pastoral' OR c.assigned_to=$1 OR c.opened_by=$1 OR x.created_by=$1)) n ON true ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,c.created_at DESC LIMIT 300`,[actorUserId]);return r.rows}
export async function listPastoralCasesPage(actorUserId:string,requestedPage=1){
 const pageSize=20;
 const count=await databasePool.query("SELECT count(*)::int AS total FROM app.pastoral_cases");
 const total=Number(count.rows[0]?.total??0);
 const totalPages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(totalPages,Math.max(1,Number.isFinite(requestedPage)?Math.floor(requestedPage):1));
 const result=await databasePool.query(
  `SELECT c.id,c.case_number,c.member_id,c.assigned_to,c.case_type,c.priority,c.status,c.summary,
   to_char(c.due_date,'YYYY-MM-DD') AS due_date,c.created_at,
   concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name,m.member_number,
   u.name AS assigned_name,coalesce(n.notes,'[]'::json) AS notes
   FROM app.pastoral_cases c
   JOIN app.members m ON m.id=c.member_id
   LEFT JOIN public."user" u ON u.id=c.assigned_to
   LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object('id',x.id,'note',x.note,'visibility',x.visibility,'created_at',x.created_at,'created_by_name',nu.name) ORDER BY x.created_at DESC) AS notes
    FROM app.pastoral_case_notes x
    LEFT JOIN public."user" nu ON nu.id=x.created_by
    WHERE x.case_id=c.id AND (x.visibility='pastoral' OR c.assigned_to=$1 OR c.opened_by=$1 OR x.created_by=$1)
   ) n ON true
   ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,c.created_at DESC,c.id DESC
   LIMIT $2 OFFSET $3`,
  [actorUserId,pageSize,(page-1)*pageSize],
 );
 return {items:result.rows,total,page,pageSize,totalPages};
}
export async function createPastoralCase(input:{memberId:string;caseType:string;priority:string;summary:string;assignedTo?:string|null;dueDate?:string|null},actor:string){
 const c=await databasePool.connect();
 try{
  await c.query('BEGIN');
  const r=await c.query("INSERT INTO app.pastoral_cases(member_id,case_type,priority,summary,assigned_to,due_date,opened_by) SELECT id,$2,$3,$4,$5,$6,$7 FROM app.members WHERE id=$1 AND deleted_at IS NULL RETURNING id,case_number,status",[input.memberId,input.caseType,input.priority,input.summary.trim(),input.assignedTo??null,input.dueDate??null,actor]);
  if(!r.rowCount)throw new Error('MEMBER_NOT_FOUND');
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'pastoral_case.created','pastoral_case',$2,$3::jsonb)",[actor,r.rows[0].id,JSON.stringify({case_type:input.caseType,priority:input.priority})]);
  await c.query('COMMIT');return r.rows[0];
 }catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}
}
export async function addPastoralNote(caseId:string,note:string,visibility:"pastoral"|"case_team",actor:string){const c=await databasePool.connect();try{await c.query("BEGIN");const exists=await c.query("SELECT id,assigned_to,opened_by FROM app.pastoral_cases WHERE id=$1 FOR UPDATE",[caseId]);if(!exists.rowCount){await c.query("ROLLBACK");return false}if(visibility==="case_team"&&exists.rows[0].assigned_to!==actor&&exists.rows[0].opened_by!==actor){await c.query("ROLLBACK");return false}await c.query("INSERT INTO app.pastoral_case_notes(case_id,note,visibility,created_by) VALUES($1,$2,$3,$4)",[caseId,note.trim(),visibility,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'pastoral_case.note_added','pastoral_case',$2,$3::jsonb)",[actor,caseId,JSON.stringify({visibility})]);await c.query("COMMIT");return true}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}
export async function updatePastoralCase(id:string,input:{status:string;priority:string;assignedTo?:string|null},actor:string){
 const c=await databasePool.connect();
 try{
  await c.query('BEGIN');
  const current=await c.query('SELECT id,status,priority,assigned_to FROM app.pastoral_cases WHERE id=$1 FOR UPDATE',[id]);
  if(!current.rowCount){await c.query('ROLLBACK');return null;}
  const old=current.rows[0];
  const r=await c.query("UPDATE app.pastoral_cases SET status=$2,priority=$3,assigned_to=CASE WHEN $4::boolean THEN $5 ELSE assigned_to END,closed_at=CASE WHEN $2 IN ('resolved','closed') THEN COALESCE(closed_at,now()) ELSE NULL END,updated_at=now() WHERE id=$1 RETURNING id,case_number,status",[id,input.status,input.priority,input.assignedTo!==undefined,input.assignedTo??null]);
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'pastoral_case.updated','pastoral_case',$2,$3::jsonb)",[actor,id,JSON.stringify({previous_status:old.status,status:input.status,previous_priority:old.priority,priority:input.priority,assignment_changed:input.assignedTo!==undefined})]);
  await c.query('COMMIT');return r.rows[0];
 }catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}
}
export async function listDiscipleship(){const [paths,enrollments]=await Promise.all([databasePool.query(`SELECT p.id,p.path_number,p.name,p.description,p.status,count(e.id) FILTER(WHERE e.status IN ('active','paused'))::int AS active_enrollments FROM app.discipleship_paths p LEFT JOIN app.discipleship_enrollments e ON e.path_id=p.id GROUP BY p.id ORDER BY p.created_at DESC`),databasePool.query(`SELECT e.id,e.path_id,e.member_id,e.status,e.mentor_user_id,to_char(e.started_on,'YYYY-MM-DD') AS started_on,to_char(e.target_date,'YYYY-MM-DD') AS target_date,p.name AS path_name,m.member_number,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name,u.name AS mentor_name,coalesce(ci.check_ins,'[]'::json) AS check_ins FROM app.discipleship_enrollments e JOIN app.discipleship_paths p ON p.id=e.path_id JOIN app.members m ON m.id=e.member_id LEFT JOIN public."user" u ON u.id=e.mentor_user_id LEFT JOIN LATERAL (SELECT json_agg(json_build_object('id',x.id,'session_date',to_char(x.session_date,'YYYY-MM-DD'),'progress',x.progress,'next_steps',x.next_steps,'created_at',x.created_at) ORDER BY x.session_date DESC) AS check_ins FROM app.discipleship_check_ins x WHERE x.enrollment_id=e.id) ci ON true ORDER BY CASE e.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,e.created_at DESC LIMIT 400`)]);return {paths:paths.rows,enrollments:enrollments.rows}}
export async function createDiscipleshipPath(input:{name:string;description:string},actor:string){const c=await databasePool.connect();try{await c.query('BEGIN');const r=await c.query("INSERT INTO app.discipleship_paths(name,description,created_by) VALUES($1,$2,$3) RETURNING id,path_number,name,status",[input.name.trim(),input.description.trim()||null,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'discipleship.path_created','discipleship_path',$2,'{}'::jsonb)",[actor,r.rows[0].id]);await c.query('COMMIT');return r.rows[0];}catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}}
export async function enrollMember(input:{pathId:string;memberId:string;mentorUserId?:string|null;targetDate?:string|null;notes?:string},actor:string){const c=await databasePool.connect();try{await c.query('BEGIN');const r=await c.query("INSERT INTO app.discipleship_enrollments(path_id,member_id,mentor_user_id,target_date,notes,enrolled_by) SELECT p.id,m.id,$3,$4,$5,$6 FROM app.discipleship_paths p JOIN app.members m ON m.id=$2 WHERE p.id=$1 AND p.status='active' AND m.deleted_at IS NULL AND m.membership_status='active' RETURNING id,status",[input.pathId,input.memberId,input.mentorUserId??null,input.targetDate??null,input.notes??null,actor]);if(!r.rowCount)throw new Error('PATH_OR_MEMBER_NOT_FOUND');await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'discipleship.member_enrolled','discipleship_enrollment',$2,$3::jsonb)",[actor,r.rows[0].id,JSON.stringify({path_id:input.pathId,member_id:input.memberId})]);await c.query('COMMIT');return r.rows[0];}catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}}
export async function updateDiscipleshipEnrollment(id:string,status:string,actor:string){const c=await databasePool.connect();try{await c.query('BEGIN');const current=await c.query('SELECT id,status FROM app.discipleship_enrollments WHERE id=$1 FOR UPDATE',[id]);if(!current.rowCount){await c.query('ROLLBACK');return null;}const old=current.rows[0];const r=await c.query("UPDATE app.discipleship_enrollments SET status=$2,completed_at=CASE WHEN $2='completed' THEN COALESCE(completed_at,now()) ELSE NULL END,updated_at=now() WHERE id=$1 RETURNING id,status",[id,status]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'discipleship.enrollment_updated','discipleship_enrollment',$2,$3::jsonb)",[actor,id,JSON.stringify({previous_status:old.status,status})]);await c.query('COMMIT');return r.rows[0];}catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}}
export async function getMyDiscipleship(userId:string) {
 const r=await databasePool.query(`
  SELECT e.id,e.status,to_char(e.started_on,'YYYY-MM-DD') AS started_on,
   to_char(e.target_date,'YYYY-MM-DD') AS target_date,
   p.name AS path_name,p.description AS path_description,
   u.name AS mentor_name,
   coalesce(ci.check_in_count,0)::int AS check_in_count,
   to_char(ci.last_check_in,'YYYY-MM-DD') AS last_check_in
  FROM app.members m
  JOIN app.discipleship_enrollments e ON e.member_id=m.id
  JOIN app.discipleship_paths p ON p.id=e.path_id
  LEFT JOIN public."user" u ON u.id=e.mentor_user_id
  LEFT JOIN LATERAL (
   SELECT count(*)::int AS check_in_count,max(session_date) AS last_check_in
   FROM app.discipleship_check_ins WHERE enrollment_id=e.id
  ) ci ON true
  WHERE m.auth_user_id=$1 AND m.deleted_at IS NULL
   AND m.membership_status='active'
  ORDER BY CASE e.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,e.started_on DESC
 `,[userId]);
 return r.rows;
}
export async function addDiscipleshipCheckIn(id:string,input:{sessionDate:string;progress:string;nextSteps:string},actor:string){const c=await databasePool.connect();try{await c.query('BEGIN');const enrollment=await c.query("SELECT id,status FROM app.discipleship_enrollments WHERE id=$1 FOR UPDATE",[id]);if(!enrollment.rowCount||!['active','paused'].includes(enrollment.rows[0].status))throw new Error('ENROLLMENT_NOT_ACTIVE');const r=await c.query("INSERT INTO app.discipleship_check_ins(enrollment_id,session_date,progress,next_steps,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",[id,input.sessionDate,input.progress.trim(),input.nextSteps.trim()||null,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'discipleship.check_in_added','discipleship_enrollment',$2,$3::jsonb)",[actor,id,JSON.stringify({session_date:input.sessionDate,check_in_id:r.rows[0].id})]);await c.query('COMMIT');return r.rows[0];}catch(error){await c.query('ROLLBACK').catch(()=>undefined);throw error;}finally{c.release();}}
export async function listPastoralCaseQueue(limit = 5) {
  const r = await databasePool.query(`
    SELECT id, case_number, case_type, priority, status,
      to_char(due_date, 'YYYY-MM-DD') AS due_date
    FROM app.pastoral_cases
    WHERE status NOT IN ('resolved', 'closed')
    ORDER BY
      CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
      CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
      due_date ASC, created_at ASC
    LIMIT $1
  `, [limit]);
  const count = await databasePool.query(`
    SELECT count(*)::int AS total
    FROM app.pastoral_cases
    WHERE status NOT IN ('resolved', 'closed')
  `);
  return { total: count.rows[0]?.total ?? 0, items: r.rows };
}
