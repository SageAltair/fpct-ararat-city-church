import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { getLeaderMinistryReportContext,getMinistryPeriodMetrics,listLeaderMinistries,listLeaderMinistryMonthlyReportsPage,listMinistryMonthlyReportsPage,saveMinistryMonthlyReport,validateMinistryReportInput } from "@/modules/reports/infrastructure/ministry-reports";
export const runtime="nodejs";
const reviewers=["super_admin","church_admin","pastor"];
export async function GET(request:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"reports",["read"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const q=request.nextUrl.searchParams,ministryId=q.get("ministryId"),period=q.get("period");
 if(ministryId&&period&&q.get("context")==="1"){try{return NextResponse.json(await getLeaderMinistryReportContext(session.user.id,ministryId,period),{headers:{"Cache-Control":"no-store"}});}catch(e){if(e instanceof Error&&e.message==="MINISTRY_FORBIDDEN")return NextResponse.json({error:"You can only view reports for a ministry you lead."},{status:403});return NextResponse.json({error:"Invalid reporting period."},{status:422});}}
 if(ministryId&&period){try{return NextResponse.json({metrics:await getMinistryPeriodMetrics(ministryId,period,session.user.id)},{headers:{"Cache-Control":"no-store"}});}catch(e){if(e instanceof Error&&e.message==="MINISTRY_FORBIDDEN")return NextResponse.json({error:"You can only view activity for a ministry you lead."},{status:403});return NextResponse.json({error:"Invalid reporting period."},{status:422});}}
 const reviewer=reviewers.includes(session.user.role??"");
 const requestedPage=Number(q.get("page")??"1");
 const safePage=Number.isFinite(requestedPage)?Math.max(1,Math.floor(requestedPage)):1;
 try{
  const [ministries,result]=await Promise.all([
   reviewer?Promise.resolve([]):listLeaderMinistries(session.user.id),
   reviewer?listMinistryMonthlyReportsPage(safePage,25).then(value=>({reports:value.reports,pagination:{total:value.total,page:value.page,pageSize:value.pageSize,totalPages:value.totalPages}})):listLeaderMinistryMonthlyReportsPage(session.user.id,safePage,25).then(value=>({reports:value.reports,pagination:{total:value.total,page:value.page,pageSize:value.pageSize,totalPages:value.totalPages}})),
  ]);
  return NextResponse.json({ministries,reports:result.reports,reviewer,pagination:result.pagination},{headers:{"Cache-Control":"no-store"}});
 }
 catch(error){console.error("Ministry reports list failed",error);return NextResponse.json({error:"Ministry reports are temporarily unavailable."},{status:503});}
}
export async function POST(request:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"reports",["read"])))return NextResponse.json({error:"Forbidden."},{status:403});
 try{const body=await request.json(),input=validateMinistryReportInput(body),submit=body.submit===true;
 if(submit&&(!input.highlights||input.highlights.length<20||!input.nextMonthPlan||input.nextMonthPlan.length<10))return NextResponse.json({error:"Add a meaningful summary and next-month plan before submitting."},{status:422});
 const report=await saveMinistryMonthlyReport(input,session.user.id,submit);return NextResponse.json({report},{status:201});
 }catch(error){const code=error instanceof Error?error.message:"";if(code==="MINISTRY_FORBIDDEN")return NextResponse.json({error:"You can only report for a ministry you lead."},{status:403});if(code==="REPORT_LOCKED")return NextResponse.json({error:"This report has already been submitted or approved and cannot be edited."},{status:409});if(code.startsWith("INVALID_"))return NextResponse.json({error:"Check the reporting period and measurable goals."},{status:422});console.error("Ministry report save failed",error);return NextResponse.json({error:"Unable to save the ministry report."},{status:503});}
}
