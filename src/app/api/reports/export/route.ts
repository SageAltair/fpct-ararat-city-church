import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {getReportExportRows} from "@/modules/reports/infrastructure/repository";
import {csvCell} from "@/lib/csv";
import {databasePool} from "@/lib/auth";
export const runtime="nodejs";

const validDate=(value:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+"T00:00:00.000Z");return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value};
export async function GET(request:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"reports",["read"]))||!(await hasPermission(session.user.id,"reports",["export"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const q=request.nextUrl.searchParams,section=q.get("section")??"",from=q.get("from")??"",to=q.get("to")??"";
 if(!validDate(from)||!validDate(to)||from>to)return NextResponse.json({error:"Invalid report date range."},{status:422});
 const permissions:Record<string,[string,string][]>={membership:[["members","read"],["members","export"]],attendance:[["attendance","read"],["attendance","export"]],visitors:[["visitors","read"],["visitors","export"]],ministries:[["ministries","read"],["ministries","export"]],finance:[["giving","read"],["giving","export"],["expenses","read"],["expenses","export"]]};
 if(!permissions[section])return NextResponse.json({error:"Unknown report section."},{status:400});
 for(const [resource,action] of permissions[section])if(!(await hasPermission(session.user.id,resource as "members",[action])))return NextResponse.json({error:"You cannot export this report."},{status:403});
 try{const data=await getReportExportRows(section,{from,to});if(data.rows.length>20000)return NextResponse.json({error:"This report exceeds the 20,000-row export limit. Narrow the date range and try again."},{status:413});await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'report.exported',$2,NULL,$3::jsonb)",[session.user.id,section,JSON.stringify({from,to,records_exported:data.rows.length,format:"csv"})]);const csv=[data.headers,...data.rows].map(row=>row.map(csvCell).join(",")).join("\r\n");return new NextResponse("\uFEFF"+csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="fpct-'+section+'-'+from+'-to-'+to+'.csv"',"Cache-Control":"no-store"}})}
 catch(error){console.error("Report export failed",error);return NextResponse.json({error:"Report export is temporarily unavailable."},{status:503})}
}
