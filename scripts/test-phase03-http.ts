import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { mkdir, writeFile, access, unlink } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({path:".env.local"});
process.env.DATABASE_URL="postgresql://postgres@127.0.0.1:55432/fpct_phase03_test";
(process.env as Record<string,string|undefined>).NODE_ENV="production";
process.env.BETTER_AUTH_URL="http://localhost:3102";
process.env.BETTER_AUTH_TRUSTED_ORIGINS="http://localhost:3102";
process.env.CRON_SECRET="phase03-http-cron-secret-which-is-long-enough";

async function main(){
 const {auth,databasePool}=await import("@/lib/auth");
 const base="http://localhost:3102";let passed=0;
 const check=(ok:boolean,label:string)=>{assert.ok(ok,label);passed++;};
 const user=await databasePool.query("SELECT id FROM public.user WHERE role='super_admin' LIMIT 1");
 assert.ok(user.rows[0],"super administrator required");
 const actor=user.rows[0].id as string;
 const ctx=await auth.$context;
 const session=await ctx.internalAdapter.createSession(actor,false);
 const signature=createHmac("sha256",ctx.secret).update(session.token).digest("base64");
 const cookie=ctx.authCookies.sessionToken.name+"="+encodeURIComponent(session.token+"."+signature);
 const authHeaders={cookie,origin:base};assert.equal((await auth.api.getSession({headers:new Headers({cookie})}))?.user.role,"super_admin");
 const original=await (await fetch(base+"/api/church-settings",{headers:authHeaders})).json() as {settings:Record<string,unknown>};
 let campaignId:string|undefined,mediaId:string|undefined,filePath:string|undefined;
 try{
  const publicResponse=await fetch(base+"/api/public/church-settings");
  const publicData=await publicResponse.json() as {settings:{church_name:string;location:string}};
  check(publicResponse.status===200&&publicData.settings.church_name==="FPCT Ararat City Church"&&publicData.settings.location==="Singida, Tanzania","public church settings endpoint");
  const anonymousAdmin=await fetch(base+"/api/church-settings");
  check(anonymousAdmin.status===401,"admin settings API rejects anonymous request");
  const adminResponse=await fetch(base+"/api/church-settings",{headers:authHeaders});
  check(adminResponse.status===200,"authenticated admin settings read");
  const changed={...original.settings,primary_contact_name:"Phase 03 HTTP Contact",contact_email:"hello@fpctararat.or.tz",website_url:"https://fpctararat.or.tz"};
  const patch=await fetch(base+"/api/church-settings",{method:"PATCH",headers:{...authHeaders,"content-type":"application/json"},body:JSON.stringify(changed)});
  check(patch.status===200,"authenticated church settings save");
  const publicUpdated=await fetch(base+"/api/public/church-settings");
  const publicUpdatedData=await publicUpdated.json() as {settings:{primary_contact_name:string;contact_email:string;website_url:string}};
  check(publicUpdatedData.settings.primary_contact_name==="Phase 03 HTTP Contact"&&publicUpdatedData.settings.contact_email==="hello@fpctararat.or.tz"&&publicUpdatedData.settings.website_url==="https://fpctararat.or.tz","public website reflects saved settings");

  const cronMissing=await fetch(base+"/api/cron/monthly-reports",{method:"POST"});
  check(cronMissing.status===401,"cron rejects missing bearer token");
  const cronWrong=await fetch(base+"/api/cron/monthly-reports",{method:"POST",headers:{authorization:"Bearer wrong-token"}});
  check(cronWrong.status===401,"cron rejects incorrect bearer token");
  const counts=await databasePool.query("SELECT (SELECT count(*)::int FROM app.report_email_recipients WHERE is_active) AS leadership,(SELECT count(*)::int FROM app.ministry_assignments a JOIN app.members m ON m.id=a.member_id WHERE a.status='active' AND a.assignment_role IN ('leader','assistant_leader') AND m.email_communications_consent=true AND m.email_consent_at IS NOT NULL) AS leaders");
  check(counts.rows[0].leadership===0&&counts.rows[0].leaders===0,"cron test fixture has no real recipients");
  const cronValid=await fetch(base+"/api/cron/monthly-reports",{method:"POST",headers:{authorization:"Bearer "+process.env.CRON_SECRET}});
  const cronBody=await cronValid.json() as {ok?:boolean};
  check(cronValid.status===200&&cronBody.ok===true&&cronValid.headers.get("cache-control")==="no-store","cron accepts strong bearer and completes no-recipient run");

  const mediaUuid=randomUUID(),fileName=mediaUuid+".jpg";
  const storage=path.join(process.cwd(),"storage","media");await mkdir(storage,{recursive:true});
  filePath=path.join(storage,fileName);await writeFile(filePath,"phase03-http-media");
  const inserted=await databasePool.query("INSERT INTO app.media_assets(title,category,media_type,file_url,mime_type,file_size_bytes,is_public,uploaded_by) VALUES('Phase 03 HTTP media','general','image',$1,'image/jpeg',18,false,$2) RETURNING id",["/api/media/files/"+fileName,actor]);
  mediaId=inserted.rows[0].id;
  const denied=await fetch(base+"/api/media/"+mediaId,{method:"DELETE"});
  check(denied.status===401,"media delete API rejects anonymous request");
  const deleted=await fetch(base+"/api/media/"+mediaId,{method:"DELETE",headers:authHeaders});
  const deleteBody=await deleted.json() as {deleted?:boolean;fileCleanupPending?:boolean};
  check(deleted.status===200&&deleteBody.deleted===true&&deleteBody.fileCleanupPending===false,"authenticated media delete API removes record and file");
  let exists=true;try{await access(filePath);}catch{exists=false;}
  check(!exists,"media file is physically removed after API delete");
  const audit=await databasePool.query("SELECT count(*)::int AS count FROM app.audit_log WHERE action='media.deleted' AND resource_id=$1",[mediaId]);
  check(audit.rows[0].count===1,"media HTTP deletion writes audit entry");

  const draft=await fetch(base+"/api/email-campaigns",{method:"POST",headers:{...authHeaders,"content-type":"application/json"},body:JSON.stringify({title:"Phase 03 HTTP draft",subject:"Phase 03 delivery status",body:"This draft is only an integration test."})});
  const draftData=await draft.json() as {campaign?:{id:string}};
  check(draft.status===201&&Boolean(draftData.campaign?.id),"authenticated email campaign draft creation");
  campaignId=draftData.campaign!.id;
  const list=await fetch(base+"/api/email-campaigns",{headers:authHeaders});
  const listData=await list.json() as {campaigns:Array<{id:string;sent_count:number;failed_count:number;attempt_count:number}>};
  check(list.status===200&&listData.campaigns.some(item=>item.id===campaignId&&item.sent_count===0&&item.failed_count===0),"email campaign list exposes delivery counters");
  const adminPage=await fetch(base+"/admin/settings",{headers:authHeaders});
  check(adminPage.status===200,"church settings admin page renders for authorized super admin");
  console.log("PASS: "+passed+" authenticated HTTP integration checks.");
 } finally {
  if(campaignId)await databasePool.query("DELETE FROM app.email_campaigns WHERE id=$1",[campaignId]);
  if(mediaId)await databasePool.query("DELETE FROM app.media_assets WHERE id=$1",[mediaId]);
  if(filePath)await unlink(filePath).catch(()=>undefined);
  if(original.settings)await fetch(base+"/api/church-settings",{method:"PATCH",headers:{...authHeaders,"content-type":"application/json"},body:JSON.stringify(original.settings)}).catch(()=>undefined);
  await databasePool.query("DELETE FROM public.session WHERE id=$1",[session.id]);
  await databasePool.end();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});