import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { canManageMinistry, createActivityAttendanceSession } from "@/modules/ministries/infrastructure/repository";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; activityId: string }> };

export async function POST(_request: Request, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id, activityId } = await context.params;
  if (!(await hasPermission(session.user.id, "ministries", ["manage_teams"])) ||
      !(await hasPermission(session.user.id, "attendance", ["update"]))) {
    return NextResponse.json({ error: "You cannot create this attendance register." }, { status: 403 });
  }
  if (session.user.role === "ministry_leader" && !(await canManageMinistry(id, session.user.id))) {
    return NextResponse.json({ error: "You can only manage a ministry where you are an assigned leader." }, { status: 403 });
  }
  try {
    const attendance = await createActivityAttendanceSession(id, activityId, session.user.id);
    return NextResponse.json({ attendance }, { status: 200 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "ACTIVITY_NOT_FOUND") return NextResponse.json({ error: "Activity not found in this ministry." }, { status: 404 });
    if (code === "ACTIVITY_CANCELLED") return NextResponse.json({ error: "Cancelled activities cannot have attendance registers." }, { status: 409 });
    return NextResponse.json({ error: "Attendance register could not be created." }, { status: 503 });
  }
}
