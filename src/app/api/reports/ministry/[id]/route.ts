import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { reviewMinistryMonthlyReport } from "@/modules/reports/infrastructure/ministry-reports";
export const runtime="nodejs";
const reviewers=["super_admin","church_admin","pastor"];
export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!reviewers.includes(session.user.role??"")||!(await hasPermission(session.user.id,"reports",["read"])))return NextResponse.json({error:"Only pastoral and church administrators can review ministry reports."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid report."},{status:400});
 try{
  const body=await request.json();const action=body.action;
  if(action!=="approve"&&action!=="request_revision")return NextResponse.json({error:"Invalid review action."},{status:422});
  const feedback=typeof body.feedback==="string"?body.feedback.trim().slice(0,2000):"";
  if(action==="request_revision"&&feedback.length<10)return NextResponse.json({error:"Explain what needs to be improved."},{status:422});
  const report=await reviewMinistryMonthlyReport(id,session.user.id,action,feedback);return NextResponse.json({report});
 }catch(error){
  if(error instanceof Error&&error.message==="REPORT_NOT_REVIEWABLE")return NextResponse.json({error:"This report is no longer awaiting review."},{status:409});
  console.error("Ministry report review failed",error);return NextResponse.json({error:"Unable to update this report."},{status:503});
 }
}
