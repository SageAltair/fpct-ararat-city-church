import {NextResponse} from "next/server";
import {databasePool} from "@/lib/auth";
import {getResendClickHost,getResendEventOccurredAt,getResendEventRecipient,verifyResendWebhook} from "@/lib/email/resend-webhook";
export const runtime="nodejs";
export async function POST(request:Request){
 const raw=await request.text();if(raw.length>256*1024)return NextResponse.json({error:"Webhook payload is too large."},{status:413});let event;
 try{event=verifyResendWebhook(raw,request.headers,process.env.RESEND_WEBHOOK_SECRET)}
 catch(error){const message=error instanceof Error?error.message:"Webhook verification failed.";return NextResponse.json({error:message},{status:message==="Webhook verification is not configured."?503:400})}
 const messageId=event.data!.email_id!,recipient=getResendEventRecipient(event.data!.to),occurredAt=getResendEventOccurredAt(event);
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  const inserted=await c.query("INSERT INTO app.email_campaign_events(provider_event_id,provider_message_id,recipient_email,event_type,occurred_at,link_host) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(provider_event_id) DO NOTHING RETURNING id",[request.headers.get("svix-id"),messageId,recipient,event.type,occurredAt,getResendClickHost(event)]);
  if(!inserted.rowCount){await c.query("COMMIT");return NextResponse.json({received:true,duplicate:true})}
  const columns:Record<string,string>={"email.delivered":"delivered_at","email.delivery_delayed":"delivery_delayed_at","email.bounced":"bounced_at","email.complained":"complained_at","email.opened":"opened_at","email.clicked":"clicked_at"};
  const column=columns[event.type];
  if(column){const values:unknown[]=[messageId,occurredAt];const clause=recipient?(values.push(recipient)," AND lower(recipient_email)=lower($3)"):"";await c.query("UPDATE app.email_campaign_recipients SET "+column+"=coalesce("+column+",$2::timestamptz),updated_at=now() WHERE provider_message_id=$1"+clause,values)}
  if(event.type==="email.complained"&&recipient){const affected=await c.query("UPDATE app.members SET email_communications_consent=false WHERE lower(email)=lower($1) AND email_communications_consent=true RETURNING id",[recipient]);for(const member of affected.rows)await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES(NULL,'member.email_consent_revoked_by_complaint','member',$1,$2::jsonb)",[member.id,JSON.stringify({provider:"resend",providerMessageId:messageId})]);}
  await c.query("COMMIT");return NextResponse.json({received:true,duplicate:false});
 }catch(error){await c.query("ROLLBACK").catch(()=>undefined);console.error("Resend webhook persistence failed",error);return NextResponse.json({error:"Could not persist webhook event."},{status:500})}finally{c.release()}
}
