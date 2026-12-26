import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { resolveOperationalAlert } from "@/lib/observability/operational-alert-repository";
export const runtime="nodejs";
type Context={params:Promise<{id:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(_request:Request,context:Context){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(session.user.role!=="super_admin")return NextResponse.json({error:"Only the super administrator can resolve operational incidents."},{status:403});
 const {id}=await context.params;if(!uuid.test(id))return NextResponse.json({error:"Incident not found."},{status:404});
 const client=await databasePool.connect();
 try{
  await client.query("BEGIN");
  const selected=await client.query<{deduplication_key:string;event_name:string;operation:string}>("SELECT deduplication_key,event_name,operation FROM app.operational_alert_incidents WHERE id=$1 AND status='open' FOR UPDATE",[id]);
  const incident=selected.rows[0];
  if(!incident){await client.query("ROLLBACK");return NextResponse.json({error:"This incident is no longer open or does not exist."},{status:409});}
  if(!(await resolveOperationalAlert(client,incident.deduplication_key))){await client.query("ROLLBACK");return NextResponse.json({error:"The incident could not be resolved."},{status:409});}
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'operational_alert.resolved','operational_alert',$2,$3::jsonb)",[session.user.id,id,JSON.stringify({event:incident.event_name,operation:incident.operation})]);
  await client.query("COMMIT");return NextResponse.json({success:true},{headers:{"Cache-Control":"no-store"}});
 }catch(error){await client.query("ROLLBACK").catch(()=>undefined);console.error("Operational incident resolution failed:",error);return NextResponse.json({error:"The incident could not be resolved."},{status:503});}
 finally{client.release();}
}
