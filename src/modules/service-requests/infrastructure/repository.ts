import { databasePool } from "@/lib/auth";
import type { PoolClient } from "pg";
export const serviceRequestTypes = ["baptism","child_dedication","wedding","membership_certificate","membership_letter","counselling","pastoral_visit","benevolence","ministry_join","membership_correction","other"] as const;
export type ServiceRequestType = typeof serviceRequestTypes[number];
export const serviceRequestStatuses = ["submitted","under_review","approved","declined","completed","cancelled"] as const;
export type ServiceRequestStatus = typeof serviceRequestStatuses[number];
const memberSelect = "id,request_number,request_type,subject,details,preferred_date,confidentiality,status,decision_note,created_at,updated_at,reviewed_at,completed_at,cancelled_at";
const staffSelect = "r.id,r.request_number,r.request_type,r.subject,r.details,r.preferred_date,r.confidentiality,r.status,r.decision_note,r.staff_note,r.created_at,r.updated_at,r.reviewed_at,r.completed_at,r.member_id,r.submitted_by,r.assigned_to,r.reviewed_by,concat_ws(' ',m.first_name,m.middle_name,m.last_name) AS member_name,m.member_number,u.name AS assigned_name";
async function audit(c:PoolClient,actor:string,action:string,id:string,metadata:Record<string,unknown>={}) { await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'service_request',$3,$4::jsonb)",[actor,action,id,JSON.stringify(metadata)]); }
async function notify(c:PoolClient,userId:string,title:string,body:string,link:string,actor:string) { await c.query("INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by) VALUES($1,$2,$3,'general',$4,$5)",[userId,title,body,link,actor]); }
export async function listMyServiceRequestsPage(userId:string, requestedPage=1, pageSize=25) {
 const safePageSize=Math.min(100,Math.max(1,Math.floor(pageSize)||25));
 const countResult=await databasePool.query("SELECT count(*)::int AS total FROM app.service_requests WHERE submitted_by=$1",[userId]);
 const total=countResult.rows[0]?.total??0;
 const totalPages=Math.max(1,Math.ceil(total/safePageSize));
 const page=Math.min(totalPages,Math.max(1,Math.floor(requestedPage)||1));
 const pageResult=await databasePool.query("SELECT "+memberSelect+" FROM app.service_requests WHERE submitted_by=$1 ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3",[userId,safePageSize,(page-1)*safePageSize]);
 const items=pageResult.rows;
 return {items,total,page,pageSize:safePageSize,totalPages};
}
export async function listMyServiceRequests(userId:string) { return (await databasePool.query("SELECT "+memberSelect+" FROM app.service_requests WHERE submitted_by=$1 ORDER BY created_at DESC LIMIT 100",[userId])).rows; }
export async function listServiceRequestsPage(options:{assignedTo?:string;includePastoral?:boolean;query?:string;status?:string;requestType?:string;page?:number;pageSize?:number}) {
 const safePageSize=Math.min(100,Math.max(1,Math.floor(options.pageSize??25)||25));
 const scopeConditions:string[]=[];const scopeValues:unknown[]=[];
 if(options.assignedTo){scopeValues.push(options.assignedTo);scopeConditions.push("r.assigned_to=$"+scopeValues.length);}
 if(!options.includePastoral)scopeConditions.push("r.confidentiality='standard'");
 const filters=[...scopeConditions];const values=[...scopeValues];
 const term=(options.query??"").trim().slice(0,100);
 if(term){values.push("%"+term+"%");const n=values.length;filters.push("(r.request_number ILIKE $"+n+" OR r.subject ILIKE $"+n+" OR r.details ILIKE $"+n+" OR concat_ws(' ',m.first_name,m.middle_name,m.last_name) ILIKE $"+n+" OR m.member_number ILIKE $"+n+")");}
 if(options.status&&serviceRequestStatuses.includes(options.status as ServiceRequestStatus)){values.push(options.status);filters.push("r.status=$"+values.length);}
 if(options.requestType&&serviceRequestTypes.includes(options.requestType as ServiceRequestType)){values.push(options.requestType);filters.push("r.request_type=$"+values.length);}
 const where=filters.length?"WHERE "+filters.join(" AND "):"";
 const scopeWhere=scopeConditions.length?"WHERE "+scopeConditions.join(" AND "):"";
 const [countResult,statusResult]=await Promise.all([
  databasePool.query("SELECT count(*)::int AS total FROM app.service_requests r JOIN app.members m ON m.id=r.member_id "+where,values),
  databasePool.query("SELECT r.status,count(*)::int AS total FROM app.service_requests r JOIN app.members m ON m.id=r.member_id "+scopeWhere+" GROUP BY r.status",scopeValues)
 ]);
 const total=Number(countResult.rows[0]?.total??0);const totalPages=Math.max(1,Math.ceil(total/safePageSize));const page=Math.min(totalPages,Math.max(1,Math.floor(options.page??1)||1));
 const offset=(page-1)*safePageSize;
 const items=(await databasePool.query("SELECT "+staffSelect+" FROM app.service_requests r JOIN app.members m ON m.id=r.member_id LEFT JOIN public.\"user\" u ON u.id=r.assigned_to "+where+" ORDER BY CASE r.status WHEN 'submitted' THEN 0 WHEN 'under_review' THEN 1 WHEN 'approved' THEN 2 WHEN 'declined' THEN 3 WHEN 'completed' THEN 4 ELSE 5 END,r.created_at DESC,r.id DESC LIMIT $"+(values.length+1)+" OFFSET $"+(values.length+2),[...values,safePageSize,offset])).rows;
 const counts={submitted:0,under_review:0,approved:0};for(const row of statusResult.rows){if(row.status in counts)counts[row.status as keyof typeof counts]=Number(row.total);}
 return {items,total,page,pageSize:safePageSize,totalPages,counts};
}
export async function listServiceRequests(options:{assignedTo?:string;includePastoral?:boolean}) {
 const conditions:string[]=[];const values:unknown[]=[];
 if(options.assignedTo){values.push(options.assignedTo);conditions.push("r.assigned_to=$"+values.length);}
 if(!options.includePastoral)conditions.push("r.confidentiality='standard'");
 const where=conditions.length?"WHERE "+conditions.join(" AND "):"";
 return (await databasePool.query("SELECT "+staffSelect+" FROM app.service_requests r JOIN app.members m ON m.id=r.member_id LEFT JOIN public.\"user\" u ON u.id=r.assigned_to "+where+" ORDER BY CASE r.status WHEN 'submitted' THEN 0 WHEN 'under_review' THEN 1 WHEN 'approved' THEN 2 WHEN 'declined' THEN 3 WHEN 'completed' THEN 4 ELSE 5 END,r.created_at DESC LIMIT 300",values)).rows;
}
export async function isServiceRequestAssignee(userId:string,requestId:string) { return Boolean((await databasePool.query('SELECT 1 FROM app.service_requests r JOIN public."user" u ON u.id=$1 WHERE r.id=$2 AND u.role=ANY(CASE WHEN r.confidentiality=\'pastoral\' THEN ARRAY[\'super_admin\',\'pastor\']::text[] ELSE ARRAY[\'super_admin\',\'pastor\',\'church_admin\',\'secretary\',\'ministry_leader\']::text[] END)',[userId,requestId])).rowCount); }
export async function listServiceRequestAssignees() {
 const roles=["super_admin","pastor","church_admin","secretary","ministry_leader"];
 return (await databasePool.query('SELECT id,name,role FROM public."user" WHERE role=ANY($1::text[]) ORDER BY name',[roles])).rows;
}
export async function createServiceRequest(input:{requestType:ServiceRequestType;subject:string;details:string;preferredDate?:string|null;confidential?:boolean},userId:string) {
 const c=await databasePool.connect();try{await c.query("BEGIN");
 const member=await c.query("SELECT id FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active' LIMIT 1",[userId]);
 if(!member.rowCount)throw new Error("ACTIVE_MEMBER_PROFILE_REQUIRED");
 const confidential=input.requestType==="membership_correction"||input.confidential||["counselling","pastoral_visit","benevolence"].includes(input.requestType)?"pastoral":"standard";
 const result=await c.query("INSERT INTO app.service_requests(member_id,submitted_by,request_type,subject,details,preferred_date,confidentiality) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,request_number,status,created_at",[member.rows[0].id,userId,input.requestType,input.subject.trim(),input.details.trim(),input.preferredDate||null,confidential]);
 const item=result.rows[0];const roles=confidential==="pastoral"?["super_admin","pastor"]:["super_admin","pastor","church_admin","secretary"];
 const staff=await c.query('SELECT id FROM public."user" WHERE role=ANY($1::text[])',[roles]);
 for(const person of staff.rows)await notify(c,person.id,"New member service request",confidential==="pastoral"?"A confidential pastoral request is awaiting review.":"A member has submitted a service request for review.","/admin/requests",userId);
 await audit(c,userId,"service_request.submitted",item.id,{request_type:input.requestType,confidentiality:confidential});await c.query("COMMIT");return item;
 }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
}
export async function cancelOwnServiceRequest(id:string,userId:string) {
 const c=await databasePool.connect();try{await c.query("BEGIN");
 const result=await c.query("UPDATE app.service_requests SET status='cancelled',cancelled_at=now() WHERE id=$1 AND submitted_by=$2 AND status IN ('submitted','under_review') RETURNING id,request_number,confidentiality",[id,userId]);
 if(!result.rowCount){await c.query("ROLLBACK");return null;}const item=result.rows[0];await audit(c,userId,"service_request.cancelled",id,{});
 const roles=item.confidentiality==="pastoral"?["super_admin","pastor"]:["super_admin","pastor","church_admin","secretary"];const leaders=await c.query('SELECT id FROM public."user" WHERE role=ANY($1::text[])',[roles]);
 for(const person of leaders.rows)await notify(c,person.id,"Service request cancelled",item.request_number+" was cancelled by the member.","/admin/requests",userId);
 await c.query("COMMIT");return {...item,status:"cancelled"};
 }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
}
export async function updateServiceRequest(id:string,input:{status:ServiceRequestStatus;assignedTo?:string|null;decisionNote?:string;staffNote?:string},actor:string,scope:{assignedOnly?:boolean;includePastoral?:boolean}) {
 const c=await databasePool.connect();try{await c.query("BEGIN");
 const current=await c.query("SELECT id,request_number,submitted_by,status,confidentiality,assigned_to,decision_note,staff_note FROM app.service_requests WHERE id=$1 AND ($2::boolean OR confidentiality='standard') AND (NOT $3::boolean OR assigned_to=$4) FOR UPDATE",[id,scope.includePastoral??false,scope.assignedOnly??false,actor]);
 if(!current.rowCount){await c.query("ROLLBACK");return null;}const old=current.rows[0] as {id:string;request_number:string;submitted_by:string;status:ServiceRequestStatus;confidentiality:string;assigned_to:string|null;decision_note:string|null;staff_note:string|null};
 const statusChanged=input.status!==old.status;
 const assignmentChanged=input.assignedTo!==undefined&&(input.assignedTo??null)!==old.assigned_to;
 const decisionChanged=input.decisionNote!==undefined&&(input.decisionNote??"")!==(old.decision_note??"");
 const staffNoteChanged=input.staffNote!==undefined&&(input.staffNote??"")!==(old.staff_note??"");
 if(!statusChanged&&!assignmentChanged&&!decisionChanged&&!staffNoteChanged){await c.query("COMMIT");return {id:old.id,request_number:old.request_number,status:old.status,submitted_by:old.submitted_by};}
 const allowed:Record<ServiceRequestStatus,ServiceRequestStatus[]>={submitted:["under_review","approved","declined"],under_review:["approved","declined"],approved:["completed"],declined:[],completed:[],cancelled:[]};
 if(input.status!==old.status&&!allowed[old.status].includes(input.status))throw new Error("INVALID_REQUEST_TRANSITION");
 const result=await c.query("UPDATE app.service_requests SET status=$2,assigned_to=CASE WHEN $3::boolean THEN $4 ELSE assigned_to END,decision_note=CASE WHEN $5::boolean THEN $6 ELSE decision_note END,staff_note=CASE WHEN $7::boolean THEN $8 ELSE staff_note END,reviewed_by=CASE WHEN $10::boolean AND $2 IN ('under_review','approved','declined') THEN $9 ELSE reviewed_by END,reviewed_at=CASE WHEN $10::boolean AND $2 IN ('under_review','approved','declined') THEN now() ELSE reviewed_at END,completed_at=CASE WHEN $11::boolean AND $2='completed' THEN now() ELSE completed_at END WHERE id=$1 RETURNING id,request_number,status,submitted_by",[id,input.status,input.assignedTo!==undefined,input.assignedTo??null,input.decisionNote!==undefined,input.decisionNote??null,input.staffNote!==undefined,input.staffNote??null,actor,statusChanged,statusChanged]);
 const item=result.rows[0];await audit(c,actor,"service_request.updated",id,{previous_status:old.status,status:input.status,assigned_to:input.assignedTo,status_changed:statusChanged,assignment_changed:assignmentChanged,decision_note_changed:decisionChanged,staff_note_changed:staffNoteChanged});
 if(assignmentChanged&&input.assignedTo)await notify(c,input.assignedTo,"Service request assigned to you",item.request_number+" requires follow-up.","/admin/requests",actor);
 if(statusChanged||decisionChanged){const messages:Record<ServiceRequestStatus,string>={submitted:"Your request has been received.",under_review:"Your request is now being reviewed by the church.",approved:"Your request has been approved. The church will coordinate the next steps.",declined:"Your request was not approved. Please read the note from the church or contact the office.",completed:"Your request has been marked as completed.",cancelled:"Your request was cancelled."};await notify(c,item.submitted_by,"Update on "+item.request_number,[messages[input.status],input.decisionNote?.trim()].filter(Boolean).join(" "),"/member/requests",actor);}
 await c.query("COMMIT");return item;
 }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
}

export async function listDashboardServiceRequestQueue(limit = 5) {
  const [items, count] = await Promise.all([
    databasePool.query(`
      SELECT id, request_number, request_type, status,
        to_char(created_at AT TIME ZONE 'Africa/Dar_es_Salaam', 'YYYY-MM-DD') AS submitted_date
      FROM app.service_requests
      WHERE confidentiality = 'standard'
        AND status IN ('submitted', 'under_review')
      ORDER BY CASE status WHEN 'submitted' THEN 0 ELSE 1 END, created_at ASC
      LIMIT $1
    `, [limit]),
    databasePool.query(`
      SELECT count(*)::int AS total
      FROM app.service_requests
      WHERE confidentiality = 'standard'
        AND status IN ('submitted', 'under_review')
    `),
  ]);
  return { total: count.rows[0]?.total ?? 0, items: items.rows };
}
