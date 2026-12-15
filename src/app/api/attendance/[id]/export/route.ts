import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {getAttendanceSession,listAttendanceRecords} from "@/modules/attendance/infrastructure/repository";
export const runtime="nodejs";
type Context={params:Promise<{id:string}>};
function csv(value:unknown){const text=String(value??"");return '"'+text.replaceAll('"','""')+'"'}
export async function GET(_request:NextRequest,{params}:Context){const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(s.user.id,"attendance",["export"])))return NextResponse.json({error:"You cannot export attendance."},{status:403});const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid session id."},{status:400});const session=await getAttendanceSession(id);if(!session)return NextResponse.json({error:"Session not found."},{status:404});const canReadVisitors=await hasPermission(s.user.id,"visitors",["read"]);const records=await listAttendanceRecords(id,canReadVisitors);const rows=[["Session number","Session title","Session date","Status","Name","Attendee type","Reference","Checked in at","Method"],...records.map(r=>[session.session_number,session.title,session.session_date,session.status,r.name,r.attendee_type,r.reference,new Date(r.checked_in_at).toISOString(),r.check_in_method])];const body="\uFEFF"+rows.map(row=>row.map(csv).join(",")).join("\r\n");return new NextResponse(body,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="attendance-'+session.session_number+'.csv"',"Cache-Control":"no-store"}})}
