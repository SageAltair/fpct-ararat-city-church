import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { joinEventWaitlist, confirmEventWaitlistOffer } from "@/modules/events/infrastructure/waitlist";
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
  try {
    if (body.action === "confirm") {
      if (typeof body.token !== "string" || body.token.length < 32 || body.token.length > 100) return NextResponse.json({ error: "Invalid confirmation link." }, { status: 422 });
      return NextResponse.json({ registration: await confirmEventWaitlistOffer(id, body.token) });
    }
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 160 || typeof body.email !== "string" || body.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) || (typeof body.phone === "string" && body.phone.length > 40)) {
      return NextResponse.json({ error: "Provide a valid name and email address. An email address is required for waitlist offers." }, { status: 422 });
    }
    const session = await auth.api.getSession({ headers: await headers() });
    const waitlist = await joinEventWaitlist(id, { name: body.name.trim(), phone: typeof body.phone === "string" ? body.phone.trim() : null, email: body.email.trim().toLowerCase() }, session?.user.id ?? null);
    return NextResponse.json({ waitlist }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = { EVENT_UNAVAILABLE: "Registration is not available for this event.", REGISTRATION_CLOSED: "Registration is closed.", EVENT_HAS_SPACE: "A place is available. Please register normally.", WAITLIST_NOT_AVAILABLE: "This event does not have a waitlist.", WAITLIST_EMAIL_REQUIRED: "An email address is required to receive a waitlist offer.", ALREADY_ON_WAITLIST_OR_REGISTERED: "This attendee is already registered or on the waitlist.", OFFER_INVALID_OR_EXPIRED: "This offer has expired or is no longer valid." };
    return NextResponse.json({ error: messages[code] || "Waitlist request could not be completed." }, { status: ["ALREADY_ON_WAITLIST_OR_REGISTERED", "EVENT_HAS_SPACE", "OFFER_INVALID_OR_EXPIRED"].includes(code) ? 409 : code === "WAITLIST_EMAIL_REQUIRED" ? 422 : 503 });
  }
}
