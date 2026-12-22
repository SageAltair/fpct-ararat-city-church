import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { emailDeliveryConfigured } from "@/lib/email/resend";
import { CampaignDeliveryError, deliverEmailCampaign } from "@/modules/communication/application/deliver-email-campaign";

export const runtime = "nodejs";
export async function POST(request: Request,{params}:{params:Promise<{id:string}>}) {
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"email_campaigns",["queue"])))return NextResponse.json({error:"Forbidden."},{status:403});
 if(!emailDeliveryConfigured())return NextResponse.json({error:"Email delivery is not configured. Configure SMTP or Resend and restart the application."},{status:503});
 let retryUncertain=false;
 try {
  const text=await request.text();
  if(text){const body:unknown=JSON.parse(text);if(!body||typeof body!=="object"||Array.isArray(body)||("retryUncertain" in body&&typeof (body as {retryUncertain?:unknown}).retryUncertain!=="boolean"))return NextResponse.json({error:"Invalid delivery options."},{status:422});retryUncertain=(body as {retryUncertain?:boolean}).retryUncertain===true;}
 } catch { return NextResponse.json({error:"Invalid JSON."},{status:400}); }
 const {id}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Campaign not found."},{status:404});
 try{return NextResponse.json(await deliverEmailCampaign(id,session.user.id,undefined,{retryUncertain}));}
 catch(error){
  if(error instanceof CampaignDeliveryError)return NextResponse.json({error:error.message},{status:error.status});
  console.error("Email campaign delivery failed",error);
  return NextResponse.json({error:"Campaign delivery failed. Check delivery records before retrying."},{status:502});
 }
}
