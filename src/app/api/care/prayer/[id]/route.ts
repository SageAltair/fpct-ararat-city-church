import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { updatePrayerRequest, isCareStaff } from "@/modules/care/infrastructure/repository";
import { readBoundedJson } from "@/lib/security/read-bounded-json";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "prayer_requests", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const parsed = await readBoundedJson(request, 8192);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.status === 413 ? "Request body is too large." : "Invalid JSON." },
      { status: parsed.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "A valid request body is required." }, { status: 400 });
  }

  const body = parsed.value as Record<string, unknown>;
  if (
    typeof body.status !== "string" || !["open", "praying", "answered", "closed"].includes(body.status) ||
    (body.responseNotes !== undefined && (typeof body.responseNotes !== "string" || body.responseNotes.length > 2000)) ||
    (body.memberResponse !== undefined && (typeof body.memberResponse !== "string" || body.memberResponse.length > 2000)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && typeof body.assignedTo !== "string")
  ) {
    return NextResponse.json({ error: "Invalid prayer request update." }, { status: 422 });
  }

  if (typeof body.assignedTo === "string" && !(await isCareStaff(body.assignedTo))) {
    return NextResponse.json({ error: "Choose an authorized pastoral staff member." }, { status: 422 });
  }

  const item = await updatePrayerRequest((await context.params).id, {
    status: body.status,
    assignedTo: body.assignedTo as string | null | undefined,
    responseNotes: body.responseNotes as string | undefined,
    memberResponse: body.memberResponse as string | undefined,
    confidentialityScope: session.user.role === "church_admin" ? "leadership" : undefined,
  }, session.user.id);

  return item
    ? NextResponse.json({ request: item }, { headers: { "Cache-Control": "private, no-store" } })
    : NextResponse.json({ error: "Request not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
