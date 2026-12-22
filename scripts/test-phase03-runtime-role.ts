import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import { Pool } from "pg";
import type { EmailInput } from "../src/lib/email/resend";
dotenv.config({path:".env.local"});
const baseUrl="postgresql://postgres@127.0.0.1:55432/fpct_phase03_test";
const runtimeUrl=new URL(baseUrl);runtimeUrl.searchParams.set("options","-c role=fpct_local_app");
process.env.DATABASE_URL=runtimeUrl.toString();

const root=process.cwd();
async function main(){
 const {databasePool}=await import("@/lib/auth");
 const {createMember,updateMember,archiveMember}=await import("@/modules/members/infrastructure/repository");
 const {getChurchSettings,updateChurchSettings}=await import("@/modules/church-profile/infrastructure/repository");
 const {deleteMediaFile}=await import("@/modules/media/application/delete-media-file");
 const {deliverEmailCampaign}=await import("@/modules/communication/application/deliver-email-campaign");
 const admin=new Pool({connectionString:baseUrl});
 const actorRow=await databasePool.query("SELECT id,email FROM public.user WHERE role='super_admin' LIMIT 1");
 assert.ok(actorRow.rows[0]);const actor=actorRow.rows[0].id as string;const email=actorRow.rows[0].email as string;
 const role=await databasePool.query("SELECT current_user AS role");
 assert.equal(role.rows[0].role,"fpct_local_app");
 const original=await getChurchSettings();const scratch=await mkdtemp(path.join(os.tmpdir(),"fpct-runtime-role-"));
 let memberId:string|undefined,campaignId:string|undefined;
 try{
  const saved=await updateChurchSettings({...original,primary_contact_name:"Runtime Role QA"},actor);
  assert.equal(saved.primary_contact_name,"Runtime Role QA");
  await updateChurchSettings(original,actor);

  const member=await createMember({firstName:"Runtime",lastName:"Role",email,region:"Singida",preferredLocale:"sw"},actor);
  memberId=member.id;
  await databasePool.query("UPDATE app.members SET auth_user_id=$1,email_communications_consent=true,email_consent_at=now() WHERE id=$2",[actor,memberId]);
  await updateMember(memberId,{firstName:"Runtime Updated",lastName:"Role",email,region:"Singida",preferredLocale:"sw"},actor);

  const mediaId=randomUUID(),filename=mediaId+".jpg",storage=path.join(scratch,"storage","media");
  await mkdir(storage,{recursive:true});await writeFile(path.join(storage,filename),"runtime-role-media");
  await databasePool.query("INSERT INTO app.media_assets(title,category,media_type,file_url,mime_type,file_size_bytes,is_public,uploaded_by) VALUES('Runtime role media','general','image',$1,'image/jpeg',10,false,$2)",["/api/media/files/"+filename,actor]);
  const media=await databasePool.query("SELECT id FROM app.media_assets WHERE file_url=$1",["/api/media/files/"+filename]);
  process.chdir(scratch);const deleted=await deleteMediaFile(media.rows[0].id,actor);process.chdir(root);
  assert.equal(deleted.recordRemoved,true);

  campaignId=randomUUID();
  await databasePool.query("INSERT INTO app.email_campaigns(id,title,subject,body,audience,status,created_by,updated_by) VALUES($1,'Runtime role campaign','Runtime campaign test','Testing app-role delivery permissions','all_members','draft',$2,$2)",[campaignId,actor]);
  let sent=0;
  const fakeSender=async (input:EmailInput)=>{void input;sent++;return {id:"runtime-role-provider-id"};};
  const delivery=await deliverEmailCampaign(campaignId,actor,fakeSender);
  assert.equal(delivery.status,"sent");assert.equal(sent,1);
  await archiveMember(memberId,actor);
  console.log("PASS: runtime database role completed settings update, member create/update/archive, media DELETE+audit, campaign create/send+tracking. No real email was sent.");
 } finally {
  process.chdir(root);
  if(campaignId){await admin.query("DELETE FROM app.email_campaign_recipients WHERE campaign_id=$1",[campaignId]);await admin.query("DELETE FROM app.email_campaigns WHERE id=$1",[campaignId]);}
  if(memberId)await admin.query("DELETE FROM app.members WHERE id=$1",[memberId]);
  await updateChurchSettings(original,actor);
  await rm(scratch,{recursive:true,force:true});
  await databasePool.end();await admin.end();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});