import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { createMinistry, listMinistries } from "@/modules/ministries/infrastructure/repository";
export const runtime = "nodejs";
const types = ["worship","discipleship","outreach","care","operations","youth","children","general"];
export async function GET(req: NextRequest) {
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"ministries",["read"])))return NextResponse.json({error:"You cannot view ministries."},{status:403});
 return NextResponse.json({ministries:await listMinistries(req.nextUrl.searchParams.get("q")??"",s.user.role==="ministry_leader"?s.user.id:undefined)});
}
export async function POST(req: NextRequest) {
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"ministries",["create"])))return NextResponse.json({error:"You cannot create ministries."},{status:403});
 let b:Record<string,unknown>;try{b=await req.json()}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(typeof b.name!=="string"||b.name.trim().length<2||b.name.trim().length>120||typeof b.ministryType!=="string"||!types.includes(b.ministryType))return NextResponse.json({error:"Provide a valid ministry name and type."},{status:422});
 try {const ministry=await createMinistry({name:b.name,ministryType:b.ministryType,description:typeof b.description==="string"?b.description:undefined,meetingSchedule:typeof b.meetingSchedule==="string"?b.meetingSchedule:undefined},s.user.id);return NextResponse.json({ministry},{status:201});}
 catch(e){if((e as {code?:string}).code==="23505")return NextResponse.json({error:"A ministry with this name already exists."},{status:409});return NextResponse.json({error:"Ministry could not be created."},{status:503});}
}
