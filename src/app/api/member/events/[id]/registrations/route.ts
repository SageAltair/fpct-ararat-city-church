import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { registerLinkedMemberForEvent } from "@/modules/events/infrastructure/member-portal";
import { confirmMemberWaitlistOffer, joinEventWaitlist } from "@/modules/events/infrastructure/waitlist";
export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"events",["register_own"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Event not found."},{status:404});
 let body: unknown;
 try {
  body = await request.json();
 } catch {
  return NextResponse.json({error:"A valid JSON request body is required."},{status:400});
 }
 if (!body || typeof body !== "object" || Array.isArray(body)) {
  return NextResponse.json({error:"A valid request body is required."},{status:400});
 }
 const action = (body as {action?: unknown}).action ?? "register";
 if (typeof action !== "string" || !["register","join_waitlist","confirm_waitlist"].includes(action)) {
  return NextResponse.json({error:"Unsupported registration action."},{status:400});
 }
 try{
  if(action==="confirm_waitlist")return NextResponse.json({registration:await confirmMemberWaitlistOffer(id,session.user.id)});
  if(action==="join_waitlist"){
   const result=await databasePool.query("SELECT id,trim(concat_ws(' ',first_name,middle_name,last_name)) AS name,phone_number,email FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active'",[session.user.id]);
   if(!result.rowCount)return NextResponse.json({error:"MEMBER_PROFILE_REQUIRED"},{status:409});
   const m=result.rows[0];return NextResponse.json({waitlist:await joinEventWaitlist(id,{name:m.name,phone:m.phone_number,email:m.email,memberId:m.id},session.user.id)},{status:201});
  }
  return NextResponse.json({registration:await registerLinkedMemberForEvent(id,session.user.id)},{status:201});
 }catch(e){const code=e instanceof Error?e.message:"";const known=["ALREADY_REGISTERED","EVENT_FULL","EVENT_HAS_SPACE","REGISTRATION_CLOSED","EVENT_UNAVAILABLE","MEMBER_PROFILE_REQUIRED","WAITLIST_NOT_AVAILABLE","ALREADY_ON_WAITLIST_OR_REGISTERED","OFFER_INVALID_OR_EXPIRED"];return NextResponse.json({error:known.includes(code)?code:"Registration could not be completed."},{status:known.includes(code)?409:503});}
}
