import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { canManageMinistry, updateActivity } from "@/modules/ministries/infrastructure/repository";
import { validateMinistryActivityPayload } from "@/modules/ministries/application/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; activityId: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "ministries", ["manage_teams"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const { id, activityId } = await context.params;
  if (session.user.role === "ministry_leader" && !(await canManageMinistry(id, session.user.id))) return NextResponse.json({ error: "You can only manage a ministry where you are an assigned leader." }, { status: 403 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!validateMinistryActivityPayload(body)) return NextResponse.json({ error: "Check the activity title, type, valid calendar date, status, attendance count and field lengths." }, { status: 422 });
  try {
    const updated = await updateActivity(activityId, id, {
      title: (body.title as string).trim(),
      activityType: body.activityType as string,
      activityDate: body.activityDate as string,
      location: typeof body.location === "string" ? body.location.trim() : "",
      description: typeof body.description === "string" ? body.description.trim() : "",
      attendanceCount: Number(body.attendanceCount ?? 0),
      outcome: typeof body.outcome === "string" ? body.outcome.trim() : "",
      status: body.status as string,
    }, session.user.id);
    return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Activity not found in an active ministry." }, { status: 404 });
  } catch (error) {
    if ((error as { code?: string }).code === "ACTIVITY_CANCELLED") {
      return NextResponse.json({ error: "Cancelled activities cannot be reopened. Create a new activity instead." }, { status: 409 });
    }
    return NextResponse.json({ error: "Activity could not be updated." }, { status: 503 });
  }
}