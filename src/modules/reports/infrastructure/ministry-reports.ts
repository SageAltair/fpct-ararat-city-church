import { databasePool } from "@/lib/auth";

export type MinistryGoal = { name: string; target: number; actual: number; unit: string };
export type MinistryReportInput = { ministryId:string;period:string;goals:MinistryGoal[];highlights:string;challenges:string;supportNeeded:string;nextMonthPlan:string };
const periodDates=(period:string)=>{if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new Error("INVALID_PERIOD");const start=period+"-01";const end=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).toISOString().slice(0,10);return{start,end};};
const cleanText=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
const cleanGoals=(v:unknown):MinistryGoal[]=>{if(!Array.isArray(v)||v.length>12)throw new Error("INVALID_GOALS");return v.map(item=>{const g=item as Record<string,unknown>,name=cleanText(g?.name,120),unit=cleanText(g?.unit,32)||"people",target=Number(g?.target),actual=Number(g?.actual);if(!name||!Number.isFinite(target)||!Number.isFinite(actual)||target<0||actual<0||target>1000000||actual>1000000)throw new Error("INVALID_GOALS");return{name,target,actual,unit};});};
export function validateMinistryReportInput(v:unknown):MinistryReportInput{const b=v as Record<string,unknown>;if(!b||typeof b!=="object"||typeof b.ministryId!=="string"||!/^[0-9a-f-]{36}$/i.test(b.ministryId))throw new Error("INVALID_MINISTRY");if(typeof b.period!=="string")throw new Error("INVALID_PERIOD");periodDates(b.period);return{ministryId:b.ministryId,period:b.period,goals:cleanGoals(b.goals??[]),highlights:cleanText(b.highlights,3000),challenges:cleanText(b.challenges,3000),supportNeeded:cleanText(b.supportNeeded,2000),nextMonthPlan:cleanText(b.nextMonthPlan,3000)};}
async function canLead(ministryId:string,userId:string){const r=await databasePool.query(`SELECT 1 FROM app.ministry_assignments a JOIN app.members m ON m.id=a.member_id WHERE a.ministry_id=$1 AND m.auth_user_id=$2 AND a.status='active' AND a.assignment_role IN ('leader','assistant_leader') AND m.deleted_at IS NULL AND m.membership_status='active' AND EXISTS(SELECT 1 FROM app.ministries active_ministry WHERE active_ministry.id=a.ministry_id AND active_ministry.status='active') LIMIT 1`,[ministryId,userId]);return Boolean(r.rowCount);}
export async function listLeaderMinistries(userId:string){return(await databasePool.query(`SELECT DISTINCT m.id,m.name,m.ministry_number FROM app.ministries m JOIN app.ministry_assignments a ON a.ministry_id=m.id JOIN app.members p ON p.id=a.member_id WHERE m.status='active' AND p.auth_user_id=$1 AND p.deleted_at IS NULL AND p.membership_status='active' AND a.status='active' AND a.assignment_role IN ('leader','assistant_leader') ORDER BY m.name`,[userId])).rows;}
export async function getMinistryPeriodMetrics(ministryId:string,period:string,userId:string){
 const {start,end}=periodDates(period);if(!(await canLead(ministryId,userId)))throw new Error("MINISTRY_FORBIDDEN");
 const r=await databasePool.query(`SELECT count(DISTINCT a.id)::int AS activity_count,
 coalesce(sum(CASE WHEN s.id IS NULL THEN a.attendance_count WHEN s.status='cancelled' THEN 0 ELSE (SELECT count(*) FROM app.attendance_records ar WHERE ar.session_id=s.id) END),0)::int AS attendance_count,
 (SELECT count(DISTINCT ar.member_id)::int FROM app.attendance_records ar JOIN app.attendance_sessions ats ON ats.id=ar.session_id AND ats.status<>'cancelled' JOIN app.ministry_activities ma ON ma.id=ats.ministry_activity_id WHERE ma.ministry_id=$1 AND ma.activity_date BETWEEN $2::date AND $3::date) AS unique_participants
 FROM app.ministry_activities a LEFT JOIN app.attendance_sessions s ON s.ministry_activity_id=a.id
 WHERE a.ministry_id=$1 AND a.activity_date BETWEEN $2::date AND $3::date AND a.status='completed'`,[ministryId,start,end]);return r.rows[0];
}
export async function listLeaderMinistryMonthlyReportsPage(userId:string,requestedPage=1,requestedPageSize=25){
 const pageSize=Math.max(1,Math.min(100,Math.floor(requestedPageSize)||25));
 const scope="EXISTS(SELECT 1 FROM app.ministry_assignments a JOIN app.members p ON p.id=a.member_id WHERE a.ministry_id=r.ministry_id AND p.auth_user_id=$1 AND p.deleted_at IS NULL AND p.membership_status='active' AND a.status='active' AND a.assignment_role IN ('leader','assistant_leader'))";
 const count=await databasePool.query("SELECT count(*)::int AS total FROM app.ministry_monthly_reports r WHERE "+scope,[userId]);
 const total=Number(count.rows[0]?.total??0),totalPages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(totalPages,Math.max(1,Math.floor(requestedPage)||1));
 const reports=await databasePool.query("SELECT r.id,r.ministry_id,m.name AS ministry_name,r.period_start,r.period_end,r.activity_count,r.attendance_count,r.unique_participants,r.goals,r.highlights,r.challenges,r.support_needed,r.next_month_plan,r.status,r.reviewer_feedback,r.submitted_at,r.reviewed_at,r.created_at,r.updated_at,coalesce(u.name,'') AS submitted_by_name,coalesce(v.name,'') AS reviewed_by_name FROM app.ministry_monthly_reports r JOIN app.ministries m ON m.id=r.ministry_id LEFT JOIN public.\"user\" u ON u.id=r.submitted_by LEFT JOIN public.\"user\" v ON v.id=r.reviewed_by WHERE "+scope+" ORDER BY r.period_start DESC,m.name ASC,r.id DESC LIMIT $2 OFFSET $3",[userId,pageSize,(page-1)*pageSize]);
 return {reports:reports.rows,total,page,pageSize,totalPages};
}
export async function getLeaderMinistryReportContext(userId:string,ministryId:string,period:string){
 const {start}=periodDates(period);
 if(!(await canLead(ministryId,userId)))throw new Error("MINISTRY_FORBIDDEN");
 const [current,trends]=await Promise.all([
  databasePool.query("SELECT r.id,r.ministry_id,m.name AS ministry_name,r.period_start,r.period_end,r.activity_count,r.attendance_count,r.unique_participants,r.goals,r.highlights,r.challenges,r.support_needed,r.next_month_plan,r.status,r.reviewer_feedback,r.submitted_at,r.reviewed_at,r.created_at,r.updated_at,coalesce(u.name,'') AS submitted_by_name,coalesce(v.name,'') AS reviewed_by_name FROM app.ministry_monthly_reports r JOIN app.ministries m ON m.id=r.ministry_id LEFT JOIN public.\"user\" u ON u.id=r.submitted_by LEFT JOIN public.\"user\" v ON v.id=r.reviewed_by WHERE r.ministry_id=$1 AND r.period_start=$2::date LIMIT 1",[ministryId,start]),
  databasePool.query("WITH goal_points AS (SELECT r.period_start,r.status,trim(g.value->>'name') AS name,coalesce(nullif(trim(g.value->>'unit'),''),'people') AS unit,CASE WHEN jsonb_typeof(g.value->'target')='number' THEN (g.value->>'target')::numeric ELSE 0 END AS target,CASE WHEN jsonb_typeof(g.value->'actual')='number' THEN (g.value->>'actual')::numeric ELSE 0 END AS actual,row_number() OVER(PARTITION BY lower(trim(g.value->>'name')),lower(coalesce(nullif(trim(g.value->>'unit'),''),'people')) ORDER BY r.period_start DESC,r.id DESC) AS position FROM app.ministry_monthly_reports r CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.goals)='array' THEN r.goals ELSE '[]'::jsonb END) AS g(value) WHERE r.ministry_id=$1 AND r.status IN ('submitted','approved') AND trim(coalesce(g.value->>'name',''))<>'' ) SELECT name,unit,to_char(period_start,'YYYY-MM') AS month,target,actual,status FROM goal_points WHERE position<=12 ORDER BY lower(name),lower(unit),period_start ASC",[ministryId])
 ]);
 const goalTrends=trends.rows.reduce((groups: {name:string;unit:string;points:{month:string;target:number;actual:number;status:string}[]}[],row:Record<string,unknown>)=>{
  const name=String(row.name),unit=String(row.unit),key=name.toLocaleLowerCase()+"|"+unit.toLocaleLowerCase();
  let group=groups.find(item=>item.name.toLocaleLowerCase()+"|"+item.unit.toLocaleLowerCase()===key);
  if(!group){group={name,unit,points:[]};groups.push(group);}
  group.points.push({month:String(row.month),target:Number(row.target),actual:Number(row.actual),status:String(row.status)});return groups;
 },[]).sort((x:{name:string;unit:string;points:{month:string;target:number;actual:number;status:string}[]},y:{name:string;unit:string;points:{month:string;target:number;actual:number;status:string}[]})=>x.name.localeCompare(y.name));
 return {report:current.rows[0]??null,goalTrends};
}
export async function saveMinistryMonthlyReport(input:MinistryReportInput,userId:string,submit:boolean){
 const {start,end}=periodDates(input.period);const now=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Dar_es_Salaam",year:"numeric",month:"2-digit"}).format(new Date());if(input.period>now)throw new Error("INVALID_PERIOD");if(!(await canLead(input.ministryId,userId)))throw new Error("MINISTRY_FORBIDDEN");
 const c=await databasePool.connect();try{await c.query("BEGIN");
 const metrics=await c.query(`SELECT count(DISTINCT a.id)::int AS activities,coalesce(sum(CASE WHEN s.id IS NULL THEN a.attendance_count WHEN s.status='cancelled' THEN 0 ELSE (SELECT count(*) FROM app.attendance_records ar WHERE ar.session_id=s.id) END),0)::int AS attendance,(SELECT count(DISTINCT ar.member_id)::int FROM app.attendance_records ar JOIN app.attendance_sessions ats ON ats.id=ar.session_id AND ats.status<>'cancelled' JOIN app.ministry_activities ma ON ma.id=ats.ministry_activity_id WHERE ma.ministry_id=$1 AND ma.activity_date BETWEEN $2::date AND $3::date AND ma.status='completed') AS participants FROM app.ministry_activities a LEFT JOIN app.attendance_sessions s ON s.ministry_activity_id=a.id WHERE a.ministry_id=$1 AND a.activity_date BETWEEN $2::date AND $3::date AND a.status='completed'`,[input.ministryId,start,end]);
 const saved=await c.query(`INSERT INTO app.ministry_monthly_reports(ministry_id,period_start,period_end,submitted_by,activity_count,attendance_count,unique_participants,goals,highlights,challenges,support_needed,next_month_plan,status,submitted_at) VALUES($1,$2::date,$3::date,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,CASE WHEN $13='submitted' THEN now() ELSE NULL END)
 ON CONFLICT(ministry_id,period_start) DO UPDATE SET period_end=EXCLUDED.period_end,submitted_by=EXCLUDED.submitted_by,activity_count=EXCLUDED.activity_count,attendance_count=EXCLUDED.attendance_count,unique_participants=EXCLUDED.unique_participants,goals=EXCLUDED.goals,highlights=EXCLUDED.highlights,challenges=EXCLUDED.challenges,support_needed=EXCLUDED.support_needed,next_month_plan=EXCLUDED.next_month_plan,status=EXCLUDED.status,submitted_at=CASE WHEN EXCLUDED.status='submitted' THEN now() ELSE NULL END,reviewer_feedback=NULL,reviewed_by=NULL,reviewed_at=NULL WHERE app.ministry_monthly_reports.status IN('draft','needs_revision') RETURNING id,status`,[input.ministryId,start,end,userId,metrics.rows[0].activities,metrics.rows[0].attendance,metrics.rows[0].participants,JSON.stringify(input.goals),input.highlights,input.challenges,input.supportNeeded,input.nextMonthPlan,submit?"submitted":"draft"]);
 if(!saved.rowCount)throw new Error("REPORT_LOCKED");
 await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'ministry_monthly_report',$3,$4::jsonb)",[userId,submit?"ministry.report_submitted":"ministry.report_saved",saved.rows[0].id,JSON.stringify({ministry_id:input.ministryId,period:start,status:saved.rows[0].status})]);await c.query("COMMIT");return saved.rows[0];
 }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}
export async function reviewMinistryMonthlyReport(id:string,userId:string,action:"approve"|"request_revision",feedback:string){
 const c=await databasePool.connect();try{await c.query("BEGIN");const u=await c.query(`UPDATE app.ministry_monthly_reports SET status=$2,reviewer_feedback=$3,reviewed_by=$4,reviewed_at=now() WHERE id=$1 AND status='submitted' RETURNING id,ministry_id,period_start,status`,[id,action==="approve"?"approved":"needs_revision",feedback,userId]);if(!u.rowCount)throw new Error("REPORT_NOT_REVIEWABLE");
 await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'ministry_monthly_report',$3,$4::jsonb)",[userId,action==="approve"?"ministry.report_approved":"ministry.report_revision_requested",id,JSON.stringify({ministry_id:u.rows[0].ministry_id,period:u.rows[0].period_start,feedback_length:feedback.length})]);await c.query("COMMIT");return u.rows[0];
 }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}


export async function getLeadershipMinistrySnapshot(asOf: string) {
 const month = asOf.slice(0,7);
 const r = await databasePool.query(`WITH activity_window AS (
  SELECT a.ministry_id,
   count(DISTINCT a.id) FILTER (WHERE a.activity_date >= $1::date - 30 AND a.activity_date <= $1::date)::int AS recent_activities,
   count(DISTINCT a.id) FILTER (WHERE a.activity_date >= $1::date - 60 AND a.activity_date < $1::date - 30)::int AS previous_activities,
   coalesce(sum(CASE WHEN s.id IS NULL THEN a.attendance_count WHEN s.status='cancelled' THEN 0 ELSE (SELECT count(*) FROM app.attendance_records ar WHERE ar.session_id=s.id) END) FILTER (WHERE a.activity_date >= $1::date - 30 AND a.activity_date <= $1::date),0)::int AS recent_checkins,
   coalesce(sum(CASE WHEN s.id IS NULL THEN a.attendance_count WHEN s.status='cancelled' THEN 0 ELSE (SELECT count(*) FROM app.attendance_records ar WHERE ar.session_id=s.id) END) FILTER (WHERE a.activity_date >= $1::date - 60 AND a.activity_date < $1::date - 30),0)::int AS previous_checkins
  FROM app.ministry_activities a LEFT JOIN app.attendance_sessions s ON s.ministry_activity_id=a.id
  WHERE a.status='completed' AND a.activity_date >= $1::date - 60 AND a.activity_date <= $1::date
  GROUP BY a.ministry_id
 ), report_window AS (
  SELECT ministry_id,status,(status IN ('submitted','approved') AND length(trim(coalesce(support_needed,'')))>0) AS support_requested,
   CASE WHEN status IN ('submitted','approved') AND jsonb_array_length(goals)>0 THEN (SELECT round(avg(CASE WHEN (g->>'target')::numeric > 0 THEN least(100,((g->>'actual')::numeric/(g->>'target')::numeric)*100) ELSE NULL END)::numeric,1) FROM jsonb_array_elements(goals) g) ELSE NULL END AS goal_attainment
  FROM app.ministry_monthly_reports WHERE period_start=($2||'-01')::date
 )
 SELECT m.id,m.name,
  coalesce(a.recent_activities,0)::int AS recent_activities,coalesce(a.previous_activities,0)::int AS previous_activities,
  coalesce(a.recent_checkins,0)::int AS recent_checkins,coalesce(a.previous_checkins,0)::int AS previous_checkins,
  coalesce(r.status,'not_submitted') AS report_status,coalesce(r.support_requested,false) AS support_requested,r.goal_attainment
 FROM app.ministries m LEFT JOIN activity_window a ON a.ministry_id=m.id LEFT JOIN report_window r ON r.ministry_id=m.id
 WHERE m.status='active' ORDER BY m.name LIMIT 200`,[asOf,month]);
 const rows: {id:string;name:string;recent_activities:number;previous_activities:number;recent_checkins:number;previous_checkins:number;report_status:string;support_requested:boolean;goal_attainment:number|null;participation_change:number|null}[] = r.rows.map((row: Record<string, unknown>) => ({...row,
  id:String(row.id),name:String(row.name),report_status:String(row.report_status),support_requested:Boolean(row.support_requested),
  recent_activities:Number(row.recent_activities),previous_activities:Number(row.previous_activities),
  recent_checkins:Number(row.recent_checkins),previous_checkins:Number(row.previous_checkins),
  goal_attainment:row.goal_attainment===null?null:Number(row.goal_attainment),
  participation_change: Number(row.previous_checkins)>0 ? Math.round((Number(row.recent_checkins)-Number(row.previous_checkins))/Number(row.previous_checkins)*100) : null,
 }));
 return {period:month,ministries:rows,
  submitted:rows.filter((row)=>["submitted","approved"].includes(row.report_status)).length,
  approved:rows.filter((row)=>row.report_status==="approved").length,
  supportRequested:rows.filter((row)=>row.support_requested).length,
  declining:rows.filter((row)=>row.previous_checkins>0&&row.participation_change!==null&&row.participation_change<0).length,
 };
}

export async function listMinistryMonthlyReportsPage(requestedPage=1,requestedPageSize=25){
 const pageSize=Math.max(1,Math.min(100,Math.floor(requestedPageSize)||25));
 const count=await databasePool.query("SELECT count(*)::int AS total FROM app.ministry_monthly_reports");
 const total=Number(count.rows[0]?.total??0);
 const totalPages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(totalPages,Math.max(1,Math.floor(requestedPage)||1));
 const reports=await databasePool.query(`SELECT r.id,r.ministry_id,m.name AS ministry_name,r.period_start,r.period_end,r.activity_count,r.attendance_count,r.unique_participants,r.goals,r.highlights,r.challenges,r.support_needed,r.next_month_plan,r.status,r.reviewer_feedback,r.submitted_at,r.reviewed_at,r.created_at,r.updated_at,coalesce(u.name,'') AS submitted_by_name,coalesce(v.name,'') AS reviewed_by_name
  FROM app.ministry_monthly_reports r
  JOIN app.ministries m ON m.id=r.ministry_id
  LEFT JOIN public."user" u ON u.id=r.submitted_by
  LEFT JOIN public."user" v ON v.id=r.reviewed_by
  ORDER BY r.period_start DESC,m.name ASC,r.id DESC
  LIMIT $1 OFFSET $2`,[pageSize,(page-1)*pageSize]);
 return {reports:reports.rows,total,page,pageSize,totalPages};
}
