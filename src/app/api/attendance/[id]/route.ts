import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { canManageAttendanceSession, closeAttendanceSession, getAttendanceSession, listAttendanceRecords } from "@/modules/attendance/infrastructure/repository";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const scopedLeader = session.user.role === "ministry_leader" && await canManageAttendanceSession(id, session.user.id);
  if (!scopedLeader && !(await hasPermission(session.user.id, "attendance", ["read"]))) {
    return NextResponse.json({ error: "You cannot view attendance." }, { status: 403 });
  }
  if (session.user.role === "ministry_leader" && !scopedLeader) return NextResponse.json({ error: "This register is outside your assigned ministry." }, { status: 403 });
  const attendance = await getAttendanceSession(id);
  if (!attendance) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const canReadVisitors = await hasPermission(session.user.id, "visitors", ["read"]);
  return NextResponse.json({ session: attendance, records: await listAttendanceRecords(id, canReadVisitors) });
}

export async function PATCH(_request: NextRequest, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const scopedLeader = session.user.role === "ministry_leader" && await canManageAttendanceSession(id, session.user.id);
  if (!scopedLeader && !(await hasPermission(session.user.id, "attendance", ["update"]))) {
    return NextResponse.json({ error: "You cannot close attendance sessions." }, { status: 403 });
  }
  if (session.user.role === "ministry_leader" && !scopedLeader) return NextResponse.json({ error: "This register is outside your assigned ministry." }, { status: 403 });
  try {
    await closeAttendanceSession(id, session.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = (error as { code?: string }).code;
    return NextResponse.json({ error: "Session not found or already closed." }, { status: code === "SESSION_NOT_OPEN" ? 409 : 503 });
  }
}
