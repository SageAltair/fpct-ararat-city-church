import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateMemberInput,type MemberInput } from "@/modules/members/application/types";
import { bulkCreateMembers } from "@/modules/members/infrastructure/repository";
export const runtime="nodejs";
type RowError={row:number;errors:string[]};
export async function POST(request:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"members",["create"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let body:Record<string,unknown>;try{const value:unknown=await request.json();if(!value||typeof value!=="object"||Array.isArray(value))return NextResponse.json({error:"Invalid import payload."},{status:400});body=value as Record<string,unknown>}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>500||typeof body.commit!=="boolean")return NextResponse.json({error:"Import between 1 and 500 member rows."},{status:422});
 const errors:RowError[]=[],valid:MemberInput[]=[],emailRows=new Map<string,number>();
 const canCreatePrivate=["super_admin","church_admin","pastor"].includes(session.user.role??"");
 for(let i=0;i<body.rows.length;i++){
  const result=validateMemberInput(body.rows[i]);
  if(!result.value){errors.push({row:i+2,errors:result.errors});continue}
  const item=result.value;
  if(!canCreatePrivate&&[item.emergencyContactName,item.emergencyContactPhone,item.notes].some(Boolean)){errors.push({row:i+2,errors:["Your role cannot import restricted pastoral or emergency-contact fields."]});continue}
  if(item.email){const email=item.email.toLowerCase();const previous=emailRows.get(email);if(previous!==undefined){errors.push({row:i+2,errors:[`Email duplicates row ${previous} in this file.`]});continue}emailRows.set(email,i+2)}
  valid.push(item);
 }
 if(emailRows.size){
  const existing=await (await import("@/lib/auth")).databasePool.query<{email:string}>("SELECT lower(email) AS email FROM app.members WHERE deleted_at IS NULL AND lower(email)=ANY($1::text[])",[[...emailRows.keys()]]);
  for(const row of existing.rows){const source=emailRows.get(row.email);if(source!==undefined)errors.push({row:source,errors:["This email already belongs to an active member."]})}
 }
 if(errors.length)return NextResponse.json({validRows:Math.max(0,body.rows.length-new Set(errors.map(x=>x.row)).size),invalidRows:new Set(errors.map(x=>x.row)).size,errors,committed:false},{status:422});
 if(!body.commit)return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:false});
 try{const result=await bulkCreateMembers(valid,session.user.id);return NextResponse.json({validRows:result.count,invalidRows:0,errors:[],committed:true,memberNumbers:result.memberNumbers})}
 catch(error){if((error as {code?:string}).code==="MEMBER_IMPORT_DUPLICATE_EMAIL"||(error as {code?:string}).code==="23505")return NextResponse.json({error:"An imported email now exists in the member directory. Refresh the preview and resolve duplicates.",committed:false},{status:409});console.error("Member CSV import failed",error);return NextResponse.json({error:"Import failed. No rows were committed."},{status:503})}
}
