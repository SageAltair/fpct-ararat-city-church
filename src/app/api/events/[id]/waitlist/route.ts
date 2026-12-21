import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {cancelWaitlistEntry,countEventWaitlist,listEventWaitlist} from "@/modules/events/infrastructure/waitlist";
export const runtime="nodejs";
export async function GET(_r:NextRequest,{params}:{params:Promise<{id:string}>}){
 const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"events",["manage_registrations"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Not found."},{status:404});
 const [entries,total]=await Promise.all([listEventWaitlist(id),countEventWaitlist(id)]);return NextResponse.json({entries,total});
}
export async function PATCH(r:NextRequest,{params}:{params:Promise<{id:string}>}){
 const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"events",["manage_registrations"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const {id}=await params;let b:Record<string,unknown>;try{b=await r.json()}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(typeof b.waitlistId!=="string"||b.action!=="cancel")return NextResponse.json({error:"Invalid waitlist action."},{status:422});
 try{await cancelWaitlistEntry(id,b.waitlistId,s.user.id);return NextResponse.json({success:true});}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Could not update waitlist."},{status:409});}
}
