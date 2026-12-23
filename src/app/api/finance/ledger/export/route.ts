import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { csvCell as cell } from "@/lib/csv";
export const runtime="nodejs";

const validDate=(v:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v};
export async function GET(req:NextRequest){
 const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 const type=req.nextUrl.searchParams.get("type")??"",from=req.nextUrl.searchParams.get("from")??"",to=req.nextUrl.searchParams.get("to")??"";
 if(!["giving","expenses"].includes(type)||!validDate(from)||!validDate(to)||from>to||to>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Dar_es_Salaam",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()))return NextResponse.json({error:"Choose a valid ledger type and date range."},{status:422});
 const resource=type==="giving"?"giving":"expenses";
 if(!(await hasPermission(s.user.id,resource,["read"]))||!(await hasPermission(s.user.id,resource,["export"])))return NextResponse.json({error:"Forbidden."},{status:403});
 try{
  const result=type==="giving"
   ?await databasePool.query(`SELECT g.giving_number,to_char(g.received_on,'YYYY-MM-DD') AS received_on,f.name AS fund,g.donor_name,g.amount::text AS amount,g.currency,g.payment_method,g.payment_status,g.payment_reference,u.name AS recorded_by,v.name AS verified_by,to_char(g.verified_at,'YYYY-MM-DD HH24:MI') AS verified_at
    FROM app.giving_records g JOIN app.giving_funds f ON f.id=g.fund_id LEFT JOIN public."user" u ON u.id=g.recorded_by LEFT JOIN public."user" v ON v.id=g.verified_by
    WHERE g.received_on BETWEEN $1::date AND $2::date ORDER BY g.received_on DESC,g.created_at DESC LIMIT 20001`,[from,to])
   :await databasePool.query(`SELECT e.expense_number,to_char(e.incurred_on,'YYYY-MM-DD') AS incurred_on,c.name AS category,e.title,e.vendor_name,e.amount::text AS amount,e.currency,e.status,e.receipt_reference,e.payment_method,u.name AS submitted_by,a.name AS approved_by,p.name AS paid_by,to_char(e.paid_at,'YYYY-MM-DD HH24:MI') AS paid_at
    FROM app.expenses e JOIN app.expense_categories c ON c.id=e.category_id LEFT JOIN public."user" u ON u.id=e.submitted_by LEFT JOIN public."user" a ON a.id=e.approved_by LEFT JOIN public."user" p ON p.id=e.paid_by
    WHERE e.incurred_on BETWEEN $1::date AND $2::date ORDER BY e.incurred_on DESC,e.created_at DESC LIMIT 20001`,[from,to]);
  if(result.rows.length>20000)return NextResponse.json({error:"This ledger exceeds the 20,000-row export limit. Narrow the date range."},{status:413});
  await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'finance.ledger_exported',$2,NULL,$3::jsonb)",[s.user.id,resource,JSON.stringify({record_type:type,records_exported:result.rows.length,from,to,format:"csv"})]);
  const keys=Object.keys(result.rows[0]??(type==="giving"?{giving_number:"",received_on:"",fund:"",donor_name:"",amount:"",currency:"",payment_method:"",payment_status:"",payment_reference:"",recorded_by:"",verified_by:"",verified_at:""}:{expense_number:"",incurred_on:"",category:"",title:"",vendor_name:"",amount:"",currency:"",status:"",receipt_reference:"",payment_method:"",submitted_by:"",approved_by:"",paid_by:"",paid_at:""}));
  const csv=[keys,...result.rows.map(row=>keys.map(key=>row[key]))].map(row=>row.map(cell).join(",")).join("\r\n");
  return new NextResponse("\uFEFF"+csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="fpct-'+type+'-ledger-'+from+'-to-'+to+'.csv"',"Cache-Control":"no-store"}});
 }catch(error){console.error("Finance ledger export failed",error);return NextResponse.json({error:"Finance ledger export is temporarily unavailable."},{status:503})}
}
