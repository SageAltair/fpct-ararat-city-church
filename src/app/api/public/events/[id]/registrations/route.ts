import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { registerForEvent } from "@/modules/events/infrastructure/repository";
export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ error: "A valid request body is required." }, { status: 400 });
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 160 || (typeof body.phone === "string" && body.phone.length > 40) || (typeof body.email === "string" && (body.email.length > 254 || Boolean(body.email.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()))) || !(typeof body.phone === "string" && body.phone.trim()) && !(typeof body.email === "string" && body.email.trim())) {
    return NextResponse.json({ error: "Provide a valid attendee name and contact details." }, { status: 422 });
  }
  const session = await auth.api.getSession({ headers: await headers() });
  try {
    const registration = await registerForEvent(id, { name: body.name.trim(), phone: typeof body.phone === "string" ? body.phone.trim() : "", email: typeof body.email === "string" ? body.email.trim() : "" }, session?.user.id ?? null);
    return NextResponse.json({ registration }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_ALREADY_REGISTERED") return NextResponse.json({ error: "This attendee is already registered for this event." }, { status: 409 });
    if (code === "EVENT_FULL") return NextResponse.json({ error: "EVENT_FULL" }, { status: 409 });
    if (code === "REGISTRATION_CLOSED" || code === "EVENT_UNAVAILABLE") return NextResponse.json({ error: "Registration is not available for this event." }, { status: 409 });
    return NextResponse.json({ error: "Registration could not be completed." }, { status: 503 });
  }
}
