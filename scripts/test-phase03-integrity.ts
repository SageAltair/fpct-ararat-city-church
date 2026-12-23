import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, access, rm } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import type { EmailInput } from "../src/lib/email/resend";
dotenv.config({path:".env.local"});
process.env.DATABASE_URL="postgresql://postgres@127.0.0.1:55432/fpct_phase03_test";
(process.env as Record<string,string|undefined>).NODE_ENV="test";
process.env.SUPABASE_SECRET_KEY="";
process.env.SUPABASE_SERVICE_ROLE_KEY="";

const root=process.cwd();
async function main(){
 const {databasePool}=await import("@/lib/auth");
 const {getChurchSettings,updateChurchSettings}=await import("@/modules/church-profile/infrastructure/repository");
 const {createMember,updateMember,archiveMember}=await import("@/modules/members/infrastructure/repository");
 const {deleteMediaFile}=await import("@/modules/media/application/delete-media-file");
 const {deleteMedia,updateMediaVisibility}=await import("@/modules/media/infrastructure/repository");
 const {deliverEmailCampaign,CampaignDeliveryError}=await import("@/modules/communication/application/deliver-email-campaign");
 const {isAuthorizedCronRequest}=await import("@/lib/cron-auth");
 let passed=0;
 const check=(condition:boolean,message:string)=>{assert.ok(condition,message);passed++;};
 const actorResult=await databasePool.query("SELECT u.id,u.email FROM public.user u WHERE u.role='super_admin' AND (to_jsonb(u)->>'emailVerified')::boolean=true ORDER BY u.id LIMIT 1");
 assert.ok(actorResult.rows[0],"Verified super administrator fixture required");
 const actor=actorResult.rows[0].id as string;
 const cleanupIds:{member?:string;campaigns?:string[];linkedMember?:string;brandMedia?:string}={};
 const mediaFiles:string[]=[];
 const original=await getChurchSettings();
 try{
  // Cron authentication rejects absent, malformed, weak and incorrect credentials.
  const secret="phase03-test-cron-secret-which-is-long-enough";
  check(isAuthorizedCronRequest(new Request("http://localhost/api/cron",{headers:{authorization:"Bearer "+secret}}),secret),"valid bearer secret");
  check(!isAuthorizedCronRequest(new Request("http://localhost/api/cron"),secret),"missing bearer secret");
  check(!isAuthorizedCronRequest(new Request("http://localhost/api/cron",{headers:{authorization:"Basic "+secret}}),secret),"wrong auth scheme");
  check(!isAuthorizedCronRequest(new Request("http://localhost/api/cron",{headers:{authorization:"Bearer "+secret+" extra"}}),secret),"trailing bearer data rejected");
  check(!isAuthorizedCronRequest(new Request("http://localhost/api/cron",{headers:{authorization:"Bearer weak"}}),"weak"),"weak configured secret rejected");

  // Church settings save, audit and public read are connected to the same row.
  const changed={...original,primary_contact_name:"Phase 03 QA Contact"};
  const saved=await updateChurchSettings(changed,actor);
  check(saved.primary_contact_name==="Phase 03 QA Contact","church settings persisted");
  const {GET:publicSettingsGET}=await import("../src/app/api/public/church-settings/route");
  const publicResponse=await publicSettingsGET();
  const publicPayload=await publicResponse.json() as {settings:{primary_contact_name:string}};
  check(publicPayload.settings.primary_contact_name==="Phase 03 QA Contact","public settings endpoint reflects saved contact");
  const settingsAudit=await databasePool.query("SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND action='church_settings.updated' AND resource_id='1'",[actor]);
  check(settingsAudit.rows[0].count>0,"church settings update audited");
  await updateChurchSettings(original,actor);

  // Church logo/favicon media must remain public and undeletable while referenced.
  const brandMediaId=randomUUID();
  cleanupIds.brandMedia=brandMediaId;
  const brandFileUrl="/api/public/media/files/"+brandMediaId+".jpg";
  await databasePool.query(
    "INSERT INTO app.media_assets(id,title,category,media_type,file_url,mime_type,file_size_bytes,is_public,uploaded_by) VALUES($1,'Phase 03 brand media','general','image',$2,'image/jpeg',10,true,$3)",
    [brandMediaId,brandFileUrl,actor],
  );
  await updateChurchSettings({...original,logo_url:brandFileUrl},actor);
  let brandDeleteBlocked=false;
  try{await deleteMedia(brandMediaId,actor);}catch(error){brandDeleteBlocked=(error as {code?:string}).code==="MEDIA_REFERENCED_BY_CHURCH_SETTINGS";}
  check(brandDeleteBlocked,"church logo media cannot be deleted while referenced");
  let brandPrivateBlocked=false;
  try{await updateMediaVisibility(brandMediaId,false,actor);}catch(error){brandPrivateBlocked=(error as {code?:string}).code==="MEDIA_REFERENCED_BY_CHURCH_SETTINGS";}
  check(brandPrivateBlocked,"church logo media cannot be made private while referenced");
  let missingBrandBlocked=false;
  try{await updateChurchSettings({...original,logo_url:"/api/public/media/files/"+randomUUID()+".jpg"},actor);}catch(error){missingBrandBlocked=(error as {code?:string}).code==="CHURCH_BRAND_MEDIA_INVALID";}
  check(missingBrandBlocked,"settings reject missing brand media");
  await updateChurchSettings(original,actor);
  await databasePool.query("DELETE FROM app.media_assets WHERE id=$1",[brandMediaId]);
  cleanupIds.brandMedia=undefined;
  // Member create/update/archive and audit entries.
  const input={firstName:"Phase",lastName:"Three",dateOfBirth:"2001-01-02",preferredLocale:"sw" as const,region:"Singida"};
  const member=await createMember(input,actor);cleanupIds.member=member.id;
  check(member.date_of_birth==="2001-01-02","date-only value remains stable");
  const auditCreated=await databasePool.query("SELECT count(*)::int AS count FROM app.audit_log WHERE resource='member' AND resource_id=$1 AND action='member.created'",[member.id]);
  check(auditCreated.rows[0].count===1,"member create and audit committed together");

  const triggerName="phase03_reject_member_audit";
  await databasePool.query("CREATE OR REPLACE FUNCTION app.phase03_reject_member_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='member.updated' AND NEW.resource_id='"+member.id+"' THEN RAISE EXCEPTION 'phase03 deliberate audit failure'; END IF; RETURN NEW; END $$");
  await databasePool.query("CREATE TRIGGER "+triggerName+" BEFORE INSERT ON app.audit_log FOR EACH ROW EXECUTE FUNCTION app.phase03_reject_member_audit()");
  let updateFailed=false;
  try{await updateMember(member.id,{...input,firstName:"Must Roll Back"},actor);}catch{updateFailed=true;}
  await databasePool.query("DROP TRIGGER "+triggerName+" ON app.audit_log");
  await databasePool.query("DROP FUNCTION app.phase03_reject_member_audit()");
  const unchanged=await databasePool.query("SELECT first_name FROM app.members WHERE id=$1",[member.id]);
  check(updateFailed&&unchanged.rows[0].first_name==="Phase","member update rolls back when audit insert fails");
  await updateMember(member.id,{...input,firstName:"Updated"},actor);
  check(await archiveMember(member.id,actor),"member archive succeeds");
  const memberAudit=await databasePool.query("SELECT action FROM app.audit_log WHERE resource='member' AND resource_id=$1 ORDER BY created_at",[member.id]);
  check(memberAudit.rows.map((r:{action:string})=>r.action).join(",")==="member.created,member.updated,member.archived","member lifecycle has one audit entry per successful mutation");

  // Media deletion quarantines the file and commits its audit record.
  const mediaId=randomUUID(),fileName=mediaId+".jpg",mediaRoot=path.join(root,"storage","media");
  await mkdir(mediaRoot,{recursive:true});const mediaPath=path.join(mediaRoot,fileName);mediaFiles.push(mediaPath);await writeFile(mediaPath,"phase03-media");
  await databasePool.query("INSERT INTO app.media_assets(title,category,media_type,file_url,mime_type,file_size_bytes,is_public,uploaded_by) VALUES($1,'general','image',$2,'image/jpeg',12,false,$3)",["Phase 03 media","/api/media/files/"+fileName,actor]);
  const mediaRow=await databasePool.query("SELECT id FROM app.media_assets WHERE file_url=$1",["/api/media/files/"+fileName]);
  const mediaResult=await deleteMediaFile(mediaRow.rows[0].id,actor);
  check(mediaResult.recordRemoved&&!mediaResult.fileCleanupPending,"media record and physical file deleted");
  let fileExists=true;try{await access(mediaPath);}catch{fileExists=false;}
  check(!fileExists,"media file removed from storage");
  const mediaAudit=await databasePool.query("SELECT count(*)::int AS count FROM app.audit_log WHERE resource='church_content' AND resource_id=$1 AND action='media.deleted'",[mediaRow.rows[0].id]);
  check(mediaAudit.rows[0].count===1,"media deletion audit persisted");

  // A failed media audit must roll back the row deletion and restore the file.
  const rollbackMediaId=randomUUID(),rollbackName=rollbackMediaId+".jpg";
  const rollbackPath=path.join(mediaRoot,rollbackName);mediaFiles.push(rollbackPath);await writeFile(rollbackPath,"restore-me");
  await databasePool.query("INSERT INTO app.media_assets(title,category,media_type,file_url,mime_type,file_size_bytes,is_public,uploaded_by) VALUES($1,'general','image',$2,'image/jpeg',10,false,$3)",["Phase 03 rollback media","/api/media/files/"+rollbackName,actor]);
  const rollbackRow=await databasePool.query("SELECT id FROM app.media_assets WHERE file_url=$1",["/api/media/files/"+rollbackName]);
  const failTrigger="phase03_reject_media_audit";
  await databasePool.query("CREATE OR REPLACE FUNCTION app.phase03_reject_media_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='media.deleted' AND NEW.resource_id='"+rollbackRow.rows[0].id+"' THEN RAISE EXCEPTION 'phase03 deliberate media audit failure'; END IF; RETURN NEW; END $$");
  await databasePool.query("CREATE TRIGGER "+failTrigger+" BEFORE INSERT ON app.audit_log FOR EACH ROW EXECUTE FUNCTION app.phase03_reject_media_audit()");
  let mediaFailed=false;try{await deleteMediaFile(rollbackRow.rows[0].id,actor);}catch{mediaFailed=true;}
  await databasePool.query("DROP TRIGGER "+failTrigger+" ON app.audit_log");
  await databasePool.query("DROP FUNCTION app.phase03_reject_media_audit()");
  const restored=await databasePool.query("SELECT count(*)::int AS count FROM app.media_assets WHERE id=$1",[rollbackRow.rows[0].id]);
  await access(rollbackPath);
  check(mediaFailed&&restored.rows[0].count===1,"failed media audit restores file and preserves DB row");
  await databasePool.query("DELETE FROM app.media_assets WHERE id=$1",[rollbackRow.rows[0].id]);
  await rm(rollbackPath,{force:true});

  // Campaign retry tracking uses a fake provider: no external email is sent.
  const user=await databasePool.query("SELECT id,email FROM public.user WHERE id=$1",[actor]);
  const linkedId=randomUUID(),campaignId=randomUUID();
  cleanupIds.linkedMember=linkedId;cleanupIds.campaigns=[campaignId];
  await databasePool.query("INSERT INTO app.members(id,member_number,auth_user_id,first_name,last_name,email,region,preferred_locale,membership_status,email_communications_consent,email_consent_at,created_by,updated_by) VALUES($1,$2,$3,'Campaign','Tester',$4,'Singida','sw','active',true,now(),$5,$5)",[linkedId,"PHASE03-"+linkedId.slice(0,8),actor,user.rows[0].email,actor]);
  await databasePool.query("INSERT INTO app.email_campaigns(id,title,subject,body,audience,status,created_by,updated_by) VALUES($1,'Phase 03 test campaign','Phase 03 delivery test','Test delivery tracking','all_members','draft',$2,$2)",[campaignId,actor]);
  let sendCalls=0;
  const fakeSender=async (_input:EmailInput)=>{ void _input;
    sendCalls++;if(sendCalls===1)throw new Error("Simulated provider rejection");
    return {id:"phase03-provider-accepted"};
  };
  const first=await deliverEmailCampaign(campaignId,actor,fakeSender);
  check(first.status==="failed"&&first.failed===1&&first.sent===0,"failed campaign delivery is visible and retryable");
  const second=await deliverEmailCampaign(campaignId,actor,fakeSender);
  check(second.status==="sent"&&second.sent===1&&second.totalSent===1,"retry marks campaign sent");
  const recipient=await databasePool.query("SELECT status,attempt_count,provider_message_id FROM app.email_campaign_recipients WHERE campaign_id=$1 AND member_id=$2",[campaignId,linkedId]);
  check(recipient.rows[0].status==="sent"&&recipient.rows[0].attempt_count===2&&recipient.rows[0].provider_message_id==="phase03-provider-accepted","per-recipient retry count and provider ID persisted");
  let duplicateBlocked=false;try{await deliverEmailCampaign(campaignId,actor,fakeSender);}catch(error){duplicateBlocked=error instanceof CampaignDeliveryError&&(error as Error & {status?:number}).status===409;}
  check(duplicateBlocked&&sendCalls===2,"already-sent campaign cannot be sent twice");

  const concurrentId=randomUUID();cleanupIds.campaigns.push(concurrentId);
  await databasePool.query("INSERT INTO app.email_campaigns(id,title,subject,body,audience,status,created_by,updated_by) VALUES($1,'Phase 03 concurrency','Concurrent send test','Test advisory locking','all_members','draft',$2,$2)",[concurrentId,actor]);
  let senderStarted=false;
  const delayedSender=async (input:EmailInput)=>{void input;senderStarted=true;await new Promise(resolve=>setTimeout(resolve,250));return {id:"phase03-concurrent-provider"};};
  const firstConcurrent=deliverEmailCampaign(concurrentId,actor,delayedSender);
  while(!senderStarted)await new Promise(resolve=>setTimeout(resolve,5));
  let concurrentBlocked=false;
  try{await deliverEmailCampaign(concurrentId,actor,delayedSender);}catch(error){concurrentBlocked=error instanceof CampaignDeliveryError&&(error as Error & {status?:number}).status===409;}
  const concurrentResult=await firstConcurrent;
  check(concurrentBlocked&&concurrentResult.status==="sent"&&concurrentResult.attempted===1,"advisory lock prevents concurrent duplicate campaign delivery");

  const campaignList=await databasePool.query("SELECT c.status,count(r.id) FILTER(WHERE r.status='sent')::int AS sent_count,count(r.id) FILTER(WHERE r.status='failed')::int AS failed_count,coalesce(sum(r.attempt_count),0)::int AS attempt_count FROM app.email_campaigns c LEFT JOIN app.email_campaign_recipients r ON r.campaign_id=c.id WHERE c.id=$1 GROUP BY c.id",[campaignId]);
  check(campaignList.rows[0].status==="sent"&&campaignList.rows[0].sent_count===1&&campaignList.rows[0].failed_count===0&&campaignList.rows[0].attempt_count===2,"campaign list delivery aggregates are accurate");

  const grants=await databasePool.query("SELECT has_table_privilege('fpct_local_app','app.media_assets','DELETE') AS media_delete,has_table_privilege('fpct_local_app','app.church_settings','UPDATE') AS settings_update,has_table_privilege('fpct_local_app','app.email_campaigns','SELECT') AS campaigns_read,has_table_privilege('fpct_local_app','app.email_campaigns','INSERT') AS campaigns_create,has_table_privilege('fpct_local_app','app.email_campaigns','UPDATE') AS campaigns_update,has_table_privilege('fpct_local_app','app.email_campaign_recipients','UPDATE') AS recipients_update");
  check(grants.rows[0].media_delete&&grants.rows[0].settings_update&&grants.rows[0].campaigns_read&&grants.rows[0].campaigns_create&&grants.rows[0].campaigns_update&&grants.rows[0].recipients_update,"runtime role has media, settings and campaign delivery permissions");
  console.log("PASS: "+passed+" Phase 03 integrity checks. All delivery calls used a fake provider.");
 } finally {
  process.chdir(root);
  for(const campaignId of cleanupIds.campaigns??[]){await databasePool.query("DELETE FROM app.email_campaign_recipients WHERE campaign_id=$1",[campaignId]);await databasePool.query("DELETE FROM app.email_campaigns WHERE id=$1",[campaignId]);}
  if(cleanupIds.linkedMember)await databasePool.query("DELETE FROM app.members WHERE id=$1",[cleanupIds.linkedMember]);
  if(cleanupIds.brandMedia)await databasePool.query("DELETE FROM app.media_assets WHERE id=$1",[cleanupIds.brandMedia]);
  if(cleanupIds.member)await databasePool.query("DELETE FROM app.members WHERE id=$1",[cleanupIds.member]);
  if(original)await updateChurchSettings(original,actor);
  for(const file of mediaFiles)await rm(file,{force:true});
  await databasePool.end();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});