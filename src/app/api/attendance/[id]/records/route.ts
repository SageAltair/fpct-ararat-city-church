import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { canManageAttendanceSession, recordAttendance } from "@/modules/attendance/infrastructure/repository";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const scopedLeader = session.user.role === "ministry_leader" && await canManageAttendanceSession(id, session.user.id);
  if (!scopedLeader && !(await hasPermission(session.user.id, "attendance", ["record"]))) {
    return NextResponse.json({ error: "You cannot record attendance." }, { status: 403 });
  }
  if (session.user.role === "ministry_leader" && !scopedLeader) return NextResponse.json({ error: "This register is outside your assigned ministry." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid attendance record." }, { status: 400 });
  const value = body as Record<string, unknown>;
  const memberId = typeof value.memberId === "string" ? value.memberId : undefined;
  const visitorId = typeof value.visitorId === "string" ? value.visitorId : undefined;
  const attendeeName = typeof value.attendeeName === "string" ? value.attendeeName.trim() : undefined;
  if (visitorId && !(await hasPermission(session.user.id, "visitors", ["read"]))) return NextResponse.json({ error: "You cannot check in linked visitor records." }, { status: 403 });
  if (Number(Boolean(memberId)) + Number(Boolean(visitorId)) + Number(Boolean(attendeeName)) !== 1) return NextResponse.json({ error: "Select exactly one member, visitor or guest name." }, { status: 422 });
  try {
    const record = await recordAttendance({ sessionId: id, memberId, visitorId, attendeeName }, session.user.id);
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string }).code;
    const status = code === "23505" || code === "SESSION_CLOSED" ? 409 : code === "SESSION_NOT_FOUND" || code === "ATTENDEE_NOT_FOUND" ? 404 : 503;
    return NextResponse.json({ error: code === "23505" ? "This person is already checked in." : error instanceof Error ? error.message : "Could not record attendance." }, { status });
  }
}
