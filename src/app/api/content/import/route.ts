import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import type { Pool, PoolClient } from "pg";
import { isValidCsvDateTime, normalizeCsvDateTime } from "@/lib/csv-date";
export const runtime="nodejs";
const eventTypes=["service","conference","fellowship","training","outreach","youth","children","general"];
const contentTypes=["sermon","teaching","article","devotional"];
type ContentRow=Record<string,unknown>&{row:number};
type Duplicate={row:number;message:string};
const dateOk=(value:string)=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
};
const eventKey=(row:ContentRow)=>String(row.title).trim().toLowerCase()+"|"+new Date(normalizeCsvDateTime(String(row.startsAt))).toISOString();
const sermonKey=(row:ContentRow)=>String(row.title).trim().toLowerCase()+"|"+String(row.sermonDate)+"|"+String(row.language);
async function findDuplicates(db:Pool|PoolClient,rows:ContentRow[]):Promise<Duplicate[]>{
 const errors:Duplicate[]=[],seen=new Map<string,number>();
 const addError=(row:number,message:string)=>{const existing=errors.find(x=>x.row===row);if(existing)existing.message+=" "+message;else errors.push({row,message})};
 const events=rows.filter(x=>x.recordType==="event"),sermons=rows.filter(x=>x.recordType==="publication");
 for(const row of events){const key="event:"+eventKey(row),previous=seen.get(key);if(previous)addError(row.row,"Duplicate event title and start time in this file (row "+previous+").");else seen.set(key,row.row)}
 for(const row of sermons){const key="sermon:"+sermonKey(row),previous=seen.get(key);if(previous)addError(row.row,"Duplicate publication title, date and language in this file (row "+previous+").");else seen.set(key,row.row)}
 const eventTitles=[...new Set(events.map(x=>String(x.title).trim().toLowerCase()))];
 if(eventTitles.length){
  const existing=await db.query<{title:string;starts_at:Date|string}>("SELECT lower(title) AS title,starts_at FROM app.church_events WHERE status<>'cancelled' AND lower(title)=ANY($1::text[])",[eventTitles]);
  const keys=new Set(existing.rows.map(x=>x.title+"|"+new Date(x.starts_at).toISOString()));
  for(const row of events)if(keys.has(eventKey(row)))addError(row.row,"An event with this title and start time already exists.");
 }
 const sermonTitles=[...new Set(sermons.map(x=>String(x.title).trim().toLowerCase()))];
 if(sermonTitles.length){
  const existing=await db.query<{title:string;sermon_date:string|Date;language:string}>("SELECT lower(title) AS title,to_char(sermon_date,'YYYY-MM-DD') AS sermon_date,language FROM app.sermons WHERE status<>'archived' AND lower(title)=ANY($1::text[])",[sermonTitles]);
  const keys=new Set(existing.rows.map(x=>x.title+"|"+String(x.sermon_date).slice(0,10)+"|"+x.language));
  for(const row of sermons)if(keys.has(sermonKey(row)))addError(row.row,"A publication with this title, date and language already exists.");
 }
 return errors;
}
export async function POST(req:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 let body:Record<string,unknown>;
 try{const value:unknown=await req.json();if(!value||typeof value!=="object"||Array.isArray(value))return NextResponse.json({error:"Invalid import payload."},{status:400});body=value as Record<string,unknown>}
 catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>500||typeof body.commit!=="boolean")return NextResponse.json({error:"Import 1 to 500 rows."},{status:422});
 const canCreateEvents=await hasPermission(session.user.id,"events",["create"]);
 const canPublishEvents=await hasPermission(session.user.id,"events",["update"]);
 const canCreateSermons=await hasPermission(session.user.id,"sermons",["create"]);
 const canPublishSermons=await hasPermission(session.user.id,"sermons",["update"]);
 const errors:Duplicate[]=[],valid:ContentRow[]=[];
 for(let index=0;index<body.rows.length;index++){
  const raw=body.rows[index],x=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
  const row=index+2,type=String(x.recordType??""),status=String(x.status??"draft"),title=typeof x.title==="string"?x.title.trim():"",issues:string[]=[];
  if(!["event","publication"].includes(type))issues.push("record_type must be event or publication.");
  if(!["draft","published"].includes(status))issues.push("status must be draft or published.");
  if(title.length<2||title.length>180)issues.push("Title must be 2 to 180 characters.");
  if(type==="event"){
   const eventType=String(x.eventType??"general"),startsAt=normalizeCsvDateTime(String(x.startsAt??"")),endsAt=x.endsAt?normalizeCsvDateTime(String(x.endsAt)):"";
   const capacity=x.capacity==null||x.capacity===""?null:Number(x.capacity);
   const registrationValue=x.registrationRequired,registrationText=typeof registrationValue==="string"?registrationValue.trim().toLowerCase():"";
   const registrationValid=registrationValue==null||registrationValue===""||typeof registrationValue==="boolean"||["true","false","yes","no","1","0"].includes(registrationText);
   const registrationRequired=registrationValue===true||["true","yes","1"].includes(registrationText);
   if(!registrationValid)issues.push("registration_required must be true or false.");
   if(!eventTypes.includes(eventType))issues.push("Invalid event_type.");
   if(!isValidCsvDateTime(String(x.startsAt??"")))issues.push("starts_at must be a real YYYY-MM-DD HH:mm date/time (Tanzania time if no offset is supplied).");
   if(endsAt&&(!isValidCsvDateTime(String(x.endsAt))||Date.parse(endsAt)<Date.parse(startsAt)))issues.push("ends_at must be a real date/time on or after starts_at.");
   if(capacity!==null&&(!Number.isInteger(capacity)||capacity<1||capacity>100000))issues.push("Invalid capacity.");
   if(String(x.location??"").length>250||String(x.description??"").length>10000)issues.push("Event fields too long.");
   if(!canCreateEvents)issues.push("No event-create permission.");
   if(status==="published"&&!canPublishEvents)issues.push("No permission to publish events.");
   if(!issues.length)valid.push({recordType:type,title,eventType,startsAt,endsAt:endsAt||null,capacity,location:String(x.location??"").trim()||null,description:String(x.description??"").trim()||null,registrationRequired,status,row});
  }else if(type==="publication"){
   const contentType=String(x.contentType??"sermon"),language=String(x.language??"sw"),sermonDate=String(x.sermonDate??"");
   const preacher=String(x.preacher??"FPCT Ararat City Church");
   if(!contentTypes.includes(contentType))issues.push("Invalid content_type.");
   if(!["sw","en"].includes(language))issues.push("language must be sw or en. Import bilingual material as two separate publications, one per language.");
   if(!dateOk(sermonDate))issues.push("sermon_date must be YYYY-MM-DD.");
   if(preacher.trim().length<2||preacher.length>160)issues.push("Invalid preacher.");
   for(const [field,max] of [["titleSw",180],["scripture",250],["summary",2000],["content",100000]] as const)if(String(x[field]??"").length>max)issues.push(field+" too long.");
   for(const field of ["audioUrl","videoUrl"])if(x[field]&&!(typeof x[field]==="string"&&/^https:\/\//i.test(x[field] as string)&&x[field].length<=1000))issues.push(field+" must be an HTTPS URL no longer than 1000 characters.");
   if(!canCreateSermons)issues.push("No publication-create permission.");
   if(status==="published"&&!canPublishSermons)issues.push("No permission to publish.");
   if(!issues.length)valid.push({recordType:type,title,contentType,language,sermonDate,preacher:preacher.trim(),titleSw:String(x.titleSw??"").trim()||null,scripture:String(x.scripture??"").trim()||null,summary:String(x.summary??"").trim()||null,content:String(x.content??"").trim()||null,audioUrl:String(x.audioUrl??"").trim()||null,videoUrl:String(x.videoUrl??"").trim()||null,status,row});
  }
  if(issues.length)errors.push({row,message:issues.join(" ")});
 }
 const duplicateErrors=await findDuplicates(databasePool as Pool,valid);
 errors.push(...duplicateErrors);
 if(errors.length)return NextResponse.json({validRows:Math.max(0,valid.length-duplicateErrors.length),invalidRows:errors.length,errors,committed:false},{status:422});
 if(!body.commit)return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:false});
 const client=await databasePool.connect();
 try{
  await client.query("BEGIN");
  const identityKeys=valid.map(x=>x.recordType==="event"?"event:"+eventKey(x):"sermon:"+sermonKey(x));
  for(const key of [...new Set(identityKeys)].sort())await client.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-content-import:"+key]);
  const raced=await findDuplicates(client,valid);
  if(raced.length){await client.query("ROLLBACK");return NextResponse.json({validRows:valid.length-raced.length,invalidRows:raced.length,errors:raced,committed:false},{status:409})}
  for(const item of valid){
   if(item.recordType==="event"){
    const event=await client.query("INSERT INTO app.church_events(title,description,event_type,location,starts_at,ends_at,registration_required,capacity,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING id",[item.title,item.description,item.eventType,item.location,item.startsAt,item.endsAt,item.registrationRequired,item.capacity,item.status,session.user.id]);
    if(item.status==="published")await client.query(`INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by) SELECT m.auth_user_id,$1,concat('Starts: ',to_char($2::timestamptz AT TIME ZONE 'Africa/Dar_es_Salaam','DD Mon YYYY, HH24:MI'),CASE WHEN $3::text IS NULL OR btrim($3::text)='' THEN '' ELSE ' at '||$3::text END),'event','/member/events',$4 FROM app.members m LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id WHERE m.auth_user_id IS NOT NULL AND m.deleted_at IS NULL AND m.membership_status='active' AND $2::timestamptz>=now() AND coalesce(pref.events_enabled,true)`,[item.title,item.startsAt,item.location,session.user.id]);
    await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.imported','church_event',$2,$3::jsonb)",[session.user.id,event.rows[0].id,JSON.stringify({status:item.status,source:"csv"})]);
   }else{
    const publication=await client.query("INSERT INTO app.sermons(title,title_sw,preacher,scripture_reference,summary,content,audio_url,video_url,sermon_date,language,status,published_at,created_by,updated_by,content_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,CASE WHEN $11='published' THEN now() END,$12,$12,$13) RETURNING id",[item.title,item.titleSw,item.preacher,item.scripture,item.summary,item.content,item.audioUrl,item.videoUrl,item.sermonDate,item.language,item.status,session.user.id,item.contentType]);
    await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'content.imported','church_content',$2,$3::jsonb)",[session.user.id,publication.rows[0].id,JSON.stringify({content_type:item.contentType,status:item.status,source:"csv"})]);
   }
  }
  await client.query("COMMIT");
  return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:true});
 }catch(error){
  await client.query("ROLLBACK").catch(()=>undefined);
  console.error("Content CSV import failed",error);
  const databaseError=error as {code?:string;constraint?:string};
  if(databaseError.code==="23514"&&databaseError.constraint==="sermons_language_check")return NextResponse.json({error:"A publication language is not supported. Use sw or en; bilingual material must be entered as separate Kiswahili and English publications. No records were saved.",committed:false},{status:422});
  return NextResponse.json({error:"Import failed. No records were saved. Check the server error log using the import time, then validate the file again.",committed:false},{status:503});
 }finally{client.release()}
}
