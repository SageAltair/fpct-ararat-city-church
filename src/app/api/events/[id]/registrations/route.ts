import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { countEventRegistrations, listEventRegistrations, updateEventRegistration } from "@/modules/events/infrastructure/registration-queries";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "events", ["manage_registrations"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const requestedOffset = Number(request.nextUrl.searchParams.get("offset") ?? 0);
  const offset = Number.isInteger(requestedOffset) && requestedOffset > 0 ? requestedOffset : 0;
  const [registrations, total] = await Promise.all([listEventRegistrations(id, 100, offset), countEventRegistrations(id)]);
  return NextResponse.json({ registrations, total, offset, limit: 100 });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "events", ["manage_registrations"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.registrationId !== "string" || !["registered", "attended", "cancelled"].includes(String(body.status))) return NextResponse.json({ error: "Invalid registration update." }, { status: 422 });
  try {
    const registration = await updateEventRegistration(id, body.registrationId, body.status as "registered" | "attended" | "cancelled", session.user.id);
    return registration ? NextResponse.json({ registration }) : NextResponse.json({ error: "Registration not found." }, { status: 404 });
  } catch (error) {
    if (error instanceof Error && error.message === "REGISTRATION_TRANSITION_INVALID") return NextResponse.json({ error: "That status change is not allowed. Follow the request workflow." }, { status: 409 });
    return NextResponse.json({ error: "Registration update failed." }, { status: 503 });
  }
}
