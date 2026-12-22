import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Pool } from "pg";
import dotenv from "dotenv";
dotenv.config({path:".env.staging.local",override:true});
const base="http://localhost:3001", token=randomBytes(6).toString("hex").toUpperCase();
const email="fpct.qa.visitor."+Date.now()+"@example.invalid", memberEmail="fpct.qa.visitor-role."+Date.now()+"@example.invalid";
const memberPassword="Qa!"+randomBytes(24).toString("base64url")+"9z";
let server:ChildProcess|undefined, adminCookie="", memberCookie="", temporaryUserId="", visitorId="", attendanceId="";
let db:Pool|undefined;
function cookieFrom(r:Response){const h=typeof r.headers.getSetCookie==="function"?r.headers.getSetCookie():[r.headers.get("set-cookie")??""];return h.flatMap(x=>x.split(/,(?=[^;]+=)/)).map(x=>x.split(";")[0].trim()).filter(Boolean).join("; ")}
async function req(method:string,url:string,cookie="",body?:unknown){return fetch(base+url,{method,headers:{origin:base,...(cookie?{cookie}:{}),...(body!==undefined?{"content-type":"application/json"}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),redirect:"manual",signal:AbortSignal.timeout(60000)})}
async function signIn(address:string,password:string){const r=await req("POST","/api/auth/sign-in/email","",{email:address,password});assert.equal(r.status,200,address+" sign-in: "+await r.clone().text());const c=cookieFrom(r);assert.ok(c.includes("better-auth.session_token="));return c}
async function main(){
 const dbUrl=new URL(process.env.DATABASE_URL??"");assert.match(dbUrl.hostname,/\.pooler\.supabase\.com$/i,"Staging pooler required");assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"),"Approved staging project required");
 const password=process.env.FPCT_STAGING_ADMIN_PASSWORD;assert.ok(password&&password.length>=12,"Secure staging admin password required");
 process.env.BETTER_AUTH_URL=base;process.env.NEXT_DIST_DIR=".next-staging-visitors-qa";
 const bin=path.join(process.cwd(),"node_modules","next","dist","bin","next");
 server=spawn(process.execPath,[bin,"dev","--webpack","-p","3001"],{cwd:process.cwd(),env:{...process.env,BETTER_AUTH_URL:base,NEXT_DIST_DIR:".next-staging-visitors-qa"},stdio:["ignore","pipe","pipe"],windowsHide:true});
 server.stdout?.on("data",x=>process.stdout.write("[staging-next] "+x));server.stderr?.on("data",x=>process.stderr.write("[staging-next] "+x));
 const deadline=Date.now()+180000;while(Date.now()<deadline&&server.exitCode===null){try{if((await fetch(base+"/login",{signal:AbortSignal.timeout(3000)})).status<500)break}catch{}await new Promise(r=>setTimeout(r,1000))}
 assert.equal(server.exitCode,null);assert.ok((await fetch(base+"/login")).status<500);console.log("PASS isolated staging server ready");
 adminCookie=await signIn("mwaigos123@gmail.com",password);
 const s=await(await req("GET","/api/auth/get-session",adminCookie)).json() as {user?:{id?:string;role?:string}};
 const adminId=s.user?.id??"";assert.ok(adminId&&s.user?.role==="super_admin");
 const parsed=new URL(process.env.DATABASE_URL!);parsed.searchParams.delete("sslmode");parsed.searchParams.delete("sslrootcert");
 db=new Pool({connectionString:parsed.toString(),max:1,idleTimeoutMillis:5000,connectionTimeoutMillis:10000,ssl:{ca:readFileSync(process.env.DATABASE_SSL_CA!,"utf8"),rejectUnauthorized:true}});
 let r=await req("POST","/api/visitors",adminCookie,{firstName:"",lastName:"Invalid"});assert.equal(r.status,422);console.log("PASS invalid visitor registration rejected");
 r=await req("POST","/api/visitors",adminCookie,{firstName:"VisitorQA",lastName:token,phoneNumber:"+255700000001",email,firstVisit:true,source:"sunday_service",preferredLocale:"sw",consentToContact:false,notes:"Temporary staging visitor QA"});
 const c=await r.json() as {visitor?:{id?:string;status?:string;visitor_number?:string}};assert.equal(r.status,201,JSON.stringify(c));visitorId=c.visitor?.id??"";assert.ok(visitorId&&c.visitor?.status==="new"&&c.visitor?.visitor_number);
 let q=await db.query("SELECT count(*)::int AS n FROM app.visitors WHERE id=$1 AND email=$2",[visitorId,email]);assert.equal(q.rows[0].n,1);console.log("PASS visitor registration and PostgreSQL persistence; visitorId="+visitorId);
 r=await req("GET","/api/visitors?q="+encodeURIComponent(token),adminCookie);const list=await r.json() as {visitors?:Array<{id:string}>};assert.equal(r.status,200);assert.ok(list.visitors?.some(v=>v.id===visitorId));
 r=await req("GET","/api/visitors/"+visitorId,adminCookie);assert.equal(r.status,200);console.log("PASS visitor search and detail");
 r=await req("PATCH","/api/visitors/"+visitorId,adminCookie,{firstName:"VisitorUpdated",status:"contacted",notes:"Updated by staging QA"});assert.equal(r.status,200,await r.clone().text());
 q=await db.query("SELECT first_name,status,notes FROM app.visitors WHERE id=$1",[visitorId]);assert.equal(q.rows[0].first_name,"VisitorUpdated");assert.equal(q.rows[0].status,"contacted");assert.equal(q.rows[0].notes,"Updated by staging QA");console.log("PASS visitor update and persistence");
 r=await req("POST","/api/visitors/"+visitorId+"/follow-ups",adminCookie,{channel:"phone",outcome:"reached",summary:"Consent gate QA"});assert.equal(r.status,409);
 r=await req("POST","/api/visitors/"+visitorId+"/follow-ups",adminCookie,{channel:"in_person",outcome:"invited",summary:"In-person welcome follow-up"});assert.equal(r.status,201,await r.clone().text());
 q=await db.query("SELECT count(*)::int AS n FROM app.visitor_follow_ups WHERE visitor_id=$1",[visitorId]);assert.equal(q.rows[0].n,1);console.log("PASS consent blocks remote follow-up but permits in-person contact");
 r=await req("PATCH","/api/visitors/"+visitorId,adminCookie,{consentToContact:true,nextFollowUpAt:"2027-01-15"});assert.equal(r.status,200);
 r=await req("POST","/api/visitors/"+visitorId+"/follow-ups",adminCookie,{channel:"whatsapp",outcome:"reached",summary:"Consent-enabled WhatsApp follow-up",nextFollowUpAt:"2027-01-22"});assert.equal(r.status,201,await r.clone().text());
 q=await db.query("SELECT consent_to_contact,contact_consent_at,contact_consent_by,(SELECT count(*)::int FROM app.visitor_follow_ups WHERE visitor_id=$1) AS n FROM app.visitors WHERE id=$1",[visitorId]);assert.equal(q.rows[0].consent_to_contact,true);assert.ok(q.rows[0].contact_consent_at&&q.rows[0].contact_consent_by===adminId);assert.equal(q.rows[0].n,2);console.log("PASS consent audit metadata and WhatsApp follow-up persist");
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Dar_es_Salaam",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 r=await req("POST","/api/attendance",adminCookie,{title:"QA Visitor Attendance "+token,sessionType:"other",sessionDate:today,venue:"Staging QA only"});
 const a=await r.json() as {session?:{id?:string;status?:string}};assert.equal(r.status,201,JSON.stringify(a));attendanceId=a.session?.id??"";assert.ok(attendanceId&&a.session?.status==="open");
 r=await req("POST","/api/attendance/"+attendanceId+"/records",adminCookie,{visitorId});assert.equal(r.status,201,await r.clone().text());
 r=await req("POST","/api/attendance/"+attendanceId+"/records",adminCookie,{visitorId});assert.equal(r.status,409);
 q=await db.query("SELECT count(*)::int AS n FROM app.attendance_records WHERE session_id=$1 AND visitor_id=$2",[attendanceId,visitorId]);assert.equal(q.rows[0].n,1);console.log("PASS visitor attendance integration and duplicate rejection; attendanceId="+attendanceId);
 r=await req("POST","/api/auth/admin/create-user",adminCookie,{email:memberEmail,name:"FPCT QA Visitor Role",password:memberPassword,data:{emailVerified:true}});
 const created=await r.json() as {user?:{id?:string;role?:string}};assert.equal(r.status,200,JSON.stringify(created));temporaryUserId=created.user?.id??"";assert.ok(temporaryUserId&&created.user?.role==="member");memberCookie=await signIn(memberEmail,memberPassword);
 const denied:Array<[string,string,unknown?]>=[["GET","/api/visitors"],["POST","/api/visitors",{firstName:"Forbidden",lastName:"QA",phoneNumber:"+255700000002"}],["GET","/api/visitors/"+visitorId],["PATCH","/api/visitors/"+visitorId,{status:"connected"}],["POST","/api/visitors/"+visitorId+"/follow-ups",{channel:"in_person",outcome:"reached",summary:"Denied"}],["DELETE","/api/visitors/"+visitorId],["POST","/api/attendance/"+attendanceId+"/records",{visitorId}]];
 for(const [method,url,body] of denied){r=await req(method,url,memberCookie,body);assert.equal(r.status,403,"member denial "+method+" "+url+" got "+r.status+" "+await r.clone().text())}
 console.log("PASS member role denied visitor registry, create, detail, update, follow-up, archive and visitor check-in");
 r=await req("GET","/api/visitors");assert.equal(r.status,401);r=await req("POST","/api/visitors","",{firstName:"No",lastName:"Auth",phoneNumber:"+255700000003"});assert.equal(r.status,401);console.log("PASS unauthenticated visitor requests return 401");
 r=await req("DELETE","/api/visitors/"+visitorId,adminCookie);assert.equal(r.status,200,await r.clone().text());
 q=await db.query("SELECT status,(archived_at IS NOT NULL) AS archived FROM app.visitors WHERE id=$1",[visitorId]);assert.equal(q.rows[0].status,"archived");assert.equal(q.rows[0].archived,true);
 r=await req("GET","/api/visitors?status=archived&q="+encodeURIComponent(token),adminCookie);
 const archivedList=await r.json() as {visitors?:Array<{id:string;status:string}>};
 assert.equal(r.status,200,"Archived visitor registry query");
 assert.ok(archivedList.visitors?.some(v=>v.id===visitorId&&v.status==="archived"),"Archived visitor remains discoverable in the archived filter");
 r=await req("GET","/api/visitors?status=all&q="+encodeURIComponent(token),adminCookie);
 const activeList=await r.json() as {visitors?:Array<{id:string}>};
 assert.equal(r.status,200);assert.ok(!activeList.visitors?.some(v=>v.id===visitorId),"Archived visitor is excluded from active/all registry results");
 r=await req("GET","/api/visitors/"+visitorId,adminCookie);assert.equal(r.status,404);
 r=await req("POST","/api/visitors/"+visitorId+"/follow-ups",adminCookie,{channel:"in_person",outcome:"reached",summary:"Closed record"});assert.equal(r.status,404,"Archived visitor is hidden before the follow-up handler can return its closed-state conflict.");
 r=await req("DELETE","/api/visitors/"+visitorId,adminCookie);assert.equal(r.status,404);console.log("PASS archive persists, remains visible in archived filter, and is excluded from active detail/follow-up operations");
 q=await db.query("SELECT (SELECT count(*)::int FROM app.audit_log WHERE resource='visitor' AND resource_id=$1 AND action='visitor.created') AS c,(SELECT count(*)::int FROM app.audit_log WHERE resource='visitor' AND resource_id=$1 AND action='visitor.updated') AS u,(SELECT count(*)::int FROM app.audit_log WHERE resource='visitor' AND resource_id=$1 AND action='visitor.follow_up_added') AS f,(SELECT count(*)::int FROM app.audit_log WHERE resource='visitor' AND resource_id=$1 AND action='visitor.archived') AS a",[visitorId]);
 assert.equal(q.rows[0].c,1);assert.ok(q.rows[0].u>=2);assert.equal(q.rows[0].f,2);assert.equal(q.rows[0].a,1);console.log("PASS visitor lifecycle audit events persist");
}
main().catch(e=>{console.error("FAIL visitor staging QA:",e instanceof Error?e.stack??e.message:"unknown");process.exitCode=1}).finally(async()=>{
 if(memberCookie)await req("POST","/api/auth/sign-out",memberCookie,{}).catch(()=>undefined);
 if(temporaryUserId&&adminCookie){const r=await req("POST","/api/auth/admin/remove-user",adminCookie,{userId:temporaryUserId}).catch(()=>undefined);if(r?.status===200)console.log("PASS temporary member account removed");else console.error("CLEANUP WARNING temporary role account removal failed")}
 if(adminCookie)await req("POST","/api/auth/sign-out",adminCookie,{}).catch(()=>undefined);
 if(visitorId){
   const cleanupSql=`DO $visitor_qa_cleanup$
DECLARE
  v_visitor uuid := '${visitorId}';
  v_session uuid := NULLIF('${attendanceId}','')::uuid;
  v_email text := '${email}';
  v_session_title text := 'QA Visitor Attendance ${token}';
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM app.visitors WHERE id=v_visitor AND email=v_email;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Refusing visitor QA cleanup: expected exactly one matching visitor, found %',v_count; END IF;
  IF v_session IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM app.attendance_sessions WHERE id=v_session AND title=v_session_title;
    IF v_count <> 1 THEN RAISE EXCEPTION 'Refusing visitor QA cleanup: expected exactly one matching attendance session, found %',v_count; END IF;
    DELETE FROM app.attendance_records WHERE session_id=v_session;
    DELETE FROM app.attendance_sessions WHERE id=v_session;
  END IF;
  DELETE FROM app.visitor_follow_ups WHERE visitor_id=v_visitor;
  DELETE FROM app.visitors WHERE id=v_visitor AND email=v_email;
  IF EXISTS (SELECT 1 FROM app.visitors WHERE id=v_visitor)
     OR EXISTS (SELECT 1 FROM app.visitor_follow_ups WHERE visitor_id=v_visitor)
     OR (v_session IS NOT NULL AND (EXISTS (SELECT 1 FROM app.attendance_records WHERE session_id=v_session) OR EXISTS (SELECT 1 FROM app.attendance_sessions WHERE id=v_session))) THEN
    RAISE EXCEPTION 'Visitor QA cleanup verification failed';
  END IF;
  -- app.audit_log rows are intentionally retained as an immutable audit trail.
END
$visitor_qa_cleanup$;`;
   writeFileSync(".tmp-staging-visitor-cleanup.sql",cleanupSql+"\n",{encoding:"utf8",mode:0o600});
   console.log("CLEANUP_SQL_READY=.tmp-staging-visitor-cleanup.sql");
 } else {
   console.log("CLEANUP_SQL_NOT_NEEDED: no visitor row was created");
 }
 if(db)await db.end().catch(()=>undefined);
 if(server&&server.exitCode===null){server.kill();await new Promise<void>(resolve=>{if(!server||server.exitCode!==null)return resolve();server.once("exit",()=>resolve());setTimeout(resolve,5000).unref()})}
 delete process.env.FPCT_STAGING_ADMIN_PASSWORD;
 console.log("TEMPORARY STAGING RECORD IDS: visitor="+visitorId+" attendanceSession="+attendanceId);
});\n