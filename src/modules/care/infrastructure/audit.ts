import {databasePool} from "@/lib/auth";

export type CareAccessScope="pastoral_cases"|"prayer_requests"|"discipleship_records";
export async function recordCareAccess(actor:string,scope:CareAccessScope,metadata:Record<string,unknown>={}){
 const resource=scope==="pastoral_cases"?"pastoral_case":scope==="prayer_requests"?"prayer_request":"discipleship";
 await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,$3,NULL,$4::jsonb)",[actor,"care.records_viewed",resource,JSON.stringify({scope,...metadata})]);
}
