import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { csvCell as cell } from "@/lib/csv";
export const runtime="nodejs";

export async function GET(req:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 const type=req.nextUrl.searchParams.get("type")??"";
 const permissions:Record<string,"events"|"sermons"|"media">={events:"events",publications:"sermons",media:"media"};
 const resource=permissions[type] as "events"|"sermons"|"media"|undefined;
 if(!resource)return NextResponse.json({error:"Choose events, publications or media."},{status:422});
 if(!(await hasPermission(session.user.id,resource,["read"]))||!(await hasPermission(session.user.id,resource,["export"])))return NextResponse.json({error:"Forbidden."},{status:403});
 try{
  let result;
  if(type==="events")result=await databasePool.query("SELECT event_number,title,description,event_type,location,to_char(starts_at AT TIME ZONE 'Africa/Dar_es_Salaam','YYYY-MM-DD HH24:MI') AS starts_at,to_char(ends_at AT TIME ZONE 'Africa/Dar_es_Salaam','YYYY-MM-DD HH24:MI') AS ends_at,registration_required,capacity,status FROM app.church_events ORDER BY starts_at DESC LIMIT 20001");
  else if(type==="publications")result=await databasePool.query("SELECT id,title,title_sw,preacher,scripture_reference,summary,content,audio_url,video_url,to_char(sermon_date,'YYYY-MM-DD') AS sermon_date,language,status,content_type FROM app.sermons ORDER BY sermon_date DESC,created_at DESC LIMIT 20001");
  else {
    const canReadPrivate=await hasPermission(session.user.id,"media",["read_private"]);
    result=await databasePool.query("SELECT id,title,description,category,media_type,file_url,mime_type,file_size_bytes,alt_text,is_public,to_char(created_at AT TIME ZONE 'Africa/Dar_es_Salaam','YYYY-MM-DD HH24:MI') AS created_at FROM app.media_assets WHERE is_public=true OR $1::boolean=true ORDER BY created_at DESC LIMIT 20001",[canReadPrivate]);
  }
  if(result.rows.length>20000)return NextResponse.json({error:"This export exceeds 20,000 rows. Narrow the source data and try again."},{status:413});
  await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'content.exported',$2,NULL,$3::jsonb)",[session.user.id,resource,JSON.stringify({records_exported:result.rows.length,record_type:type,format:"csv"})]);
  const keys=Object.keys(result.rows[0]??(type==="events"?{event_number:"",title:"",description:"",event_type:"",location:"",starts_at:"",ends_at:"",registration_required:"",capacity:"",status:""}:type==="publications"?{id:"",title:"",title_sw:"",preacher:"",scripture_reference:"",summary:"",content:"",audio_url:"",video_url:"",sermon_date:"",language:"",status:"",content_type:""}:{id:"",title:"",description:"",category:"",media_type:"",file_url:"",mime_type:"",file_size_bytes:"",alt_text:"",is_public:"",created_at:""}));
  const csv=[keys,...result.rows.map(row=>keys.map(key=>row[key]))].map(row=>row.map(cell).join(",")).join("\r\n");
  return new NextResponse("\uFEFF"+csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="fpct-'+type+'.csv"',"Cache-Control":"no-store"}});
 }catch(error){console.error("Content export failed",error);return NextResponse.json({error:"Content export is temporarily unavailable."},{status:503})}
}
