import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateMemberPatch } from "@/modules/members/application/types";
import { archiveMember, getMember, updateMember } from "@/modules/members/infrastructure/repository";
export const runtime = "nodejs";
async function currentUser() { const session = await auth.api.getSession({ headers: await headers() }); return session?.user ?? null; }
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: NextRequest, context: Context) {
 const user=await currentUser();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});const {id}=await context.params;
 if(!(await hasPermission(user.id,"members",["read"])))return NextResponse.json({error:"You do not have permission to view this member."},{status:403});
 try{const canReadNotes=["super_admin","church_admin","pastor"].includes(user.role??"");const member=await getMember(id,canReadNotes);if(!member)return NextResponse.json({error:"Member not found."},{status:404});
 await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.profile_viewed','member',$2,$3::jsonb)",[user.id,id,JSON.stringify({included_private_notes:canReadNotes})]);
 return NextResponse.json({member});}catch{return NextResponse.json({error:"Member profile is unavailable."},{status:503});}
}
export async function PATCH(request: NextRequest, context: Context) {
 const user=await currentUser();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(user.id,"members",["update"])))return NextResponse.json({error:"You do not have permission to edit member records."},{status:403});
 const {id}=await context.params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Member not found."},{status:404});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Request body must be valid JSON."},{status:400})}
 const validation=validateMemberPatch(body);if(!validation.value)return NextResponse.json({errors:validation.errors},{status:422});
 const canUpdatePrivate=["super_admin","church_admin","pastor"].includes(user.role??"");
 if(!canUpdatePrivate && ["emergencyContactName","emergencyContactPhone","notes"].some((field)=>Object.hasOwn(validation.value!,field)))return NextResponse.json({error:"You do not have permission to edit private member information."},{status:403});
 try{const member=await updateMember(id,validation.value,user.id,canUpdatePrivate);if(!member)return NextResponse.json({error:"Member not found or no editable fields supplied."},{status:404});return NextResponse.json({member});}
 catch(error){if((error as {code?:string}).code==="23505")return NextResponse.json({error:"A member with this email address already exists."},{status:409});return NextResponse.json({error:"Member profile could not be updated."},{status:503});}
}
export async function DELETE(_request: NextRequest, context: Context) {
 const user=await currentUser();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(user.id,"members",["delete"])))return NextResponse.json({error:"You do not have permission to archive members."},{status:403});
 const {id}=await context.params;try{const archived=await archiveMember(id,user.id);if(!archived)return NextResponse.json({error:"Member not found."},{status:404});return NextResponse.json({success:true});}catch{return NextResponse.json({error:"Member could not be archived."},{status:503});}
}