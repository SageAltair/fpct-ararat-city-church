import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { csvCell as csv } from "@/lib/csv";
export const runtime="nodejs";

export async function GET(request:Request){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"members",["read"]))||!(await hasPermission(session.user.id,"members",["export"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const status=new URL(request.url).searchParams.get("status")??"all";
 if(!["all","active","inactive","transferred","deceased"].includes(status))return NextResponse.json({error:"Invalid status filter."},{status:422});
 try{
  const result=await databasePool.query(`SELECT member_number,first_name,middle_name,last_name,email,phone_number,alternate_phone,
   to_char(date_of_birth,'YYYY-MM-DD') AS date_of_birth,gender,marital_status,address_line,ward,district,region,preferred_locale,
   membership_status,to_char(membership_date,'YYYY-MM-DD') AS membership_date,baptism_status,
   to_char(baptism_date,'YYYY-MM-DD') AS baptism_date,array_to_string(ministry_interests,'; ') AS ministry_interests
   FROM app.members WHERE deleted_at IS NULL AND ($1='all' OR membership_status=$1)
   ORDER BY created_at DESC,id DESC LIMIT 20001`,[status]);
  if(result.rows.length>20000)return NextResponse.json({error:"This directory is larger than the 20,000-row export limit. Narrow the status filter or use a date-bounded report export."},{status:413});
  await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.directory_exported','member',NULL,$2::jsonb)",[session.user.id,JSON.stringify({records_exported:result.rows.length,status_filter:status,format:"csv"})]);
  const keys=["member_number","first_name","middle_name","last_name","email","phone_number","alternate_phone","date_of_birth","gender","marital_status","address_line","ward","district","region","preferred_locale","membership_status","membership_date","baptism_status","baptism_date","ministry_interests"];
  const output=[keys,...result.rows.map(row=>keys.map(key=>row[key]))].map(row=>row.map(csv).join(",")).join("\r\n");
  return new NextResponse("\uFEFF"+output,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="fpct-members-'+status+'.csv"',"Cache-Control":"no-store"}});
 }catch(error){console.error("Member export failed",error);return NextResponse.json({error:"Member export unavailable."},{status:503})}
}
