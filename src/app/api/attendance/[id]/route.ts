import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {closeAttendanceSession,getAttendanceSession,listAttendanceRecords} from "@/modules/attendance/infrastructure/repository";
export const runtime="nodejs";
type Context={params:Promise<{id:string}>};
export async function GET(_request:NextRequest,{params}:Context){const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(s.user.id,"attendance",["read"])))return NextResponse.json({error:"You cannot view attendance."},{status:403});const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid session id."},{status:400});const session=await getAttendanceSession(id);if(!session)return NextResponse.json({error:"Session not found."},{status:404});const canReadVisitors=await hasPermission(s.user.id,"visitors",["read"]);return NextResponse.json({session,records:await listAttendanceRecords(id,canReadVisitors)})}
export async function PATCH(_request:NextRequest,{params}:Context){const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(s.user.id,"attendance",["update"])))return NextResponse.json({error:"You cannot close attendance sessions."},{status:403});const {id}=await params;try{await closeAttendanceSession(id,s.user.id);return NextResponse.json({ok:true})}catch(e){const code=(e as {code?:string}).code;return NextResponse.json({error:"Session not found or already closed."},{status:code==="SESSION_NOT_OPEN"?409:503})}}
