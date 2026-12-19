import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { registerLinkedMemberForEvent } from "@/modules/events/infrastructure/member-portal";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "events", ["register_own"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  try {
    const registration = await registerLinkedMemberForEvent(id, session.user.id);
    return NextResponse.json({ registration }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "ALREADY_REGISTERED") return NextResponse.json({ error: "ALREADY_REGISTERED" }, { status: 409 });
    if (code === "EVENT_FULL") return NextResponse.json({ error: "EVENT_FULL" }, { status: 409 });
    if (code === "EVENT_UNAVAILABLE" || code === "REGISTRATION_CLOSED") return NextResponse.json({ error: "REGISTRATION_CLOSED" }, { status: 409 });
    if (code === "MEMBER_PROFILE_REQUIRED") return NextResponse.json({ error: "MEMBER_PROFILE_REQUIRED" }, { status: 409 });
    return NextResponse.json({ error: "Registration could not be completed." }, { status: 503 });
  }
}
