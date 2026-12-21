import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {reverseGiving} from "@/modules/finance/infrastructure/repository";
export const runtime="nodejs";
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"giving",["refund"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const {id}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Not found."},{status:404});
 let b:Record<string,unknown>;
 try{const parsed:unknown=await req.json();if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return NextResponse.json({error:"A JSON object is required."},{status:400});b=parsed as Record<string,unknown>}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(typeof b.reason!=="string"||b.reason.trim().length<5||b.reason.length>500)return NextResponse.json({error:"A clear reversal reason is required."},{status:422});
 try {
  const reversal=await reverseGiving(id,s.user.id,b.reason.trim());
  return NextResponse.json({reversal},{status:201});
 } catch (error) {
  if((error as {code?:string}).code==="FINANCE_PERIOD_CLOSED")return NextResponse.json({error:"The current cash period is closed. The reversal cannot be posted without an authorized finance review."},{status:409});
  return NextResponse.json({error:"This contribution cannot be reversed or has already been reversed."},{status:409});
 }
}
