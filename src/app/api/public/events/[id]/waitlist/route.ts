import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { joinEventWaitlist, confirmEventWaitlistOffer } from "@/modules/events/infrastructure/waitlist";
import { enforcePublicApiRateLimit } from "@/lib/security/public-api-rate-limit";
import { readBoundedJson } from "@/lib/security/read-bounded-json";
export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  const ipLimit = await enforcePublicApiRateLimit(request, { scope: "event-waitlist-ip", identifier: id, maxRequests: 5, windowSeconds: 60 });
  if (ipLimit) return ipLimit;
  const parsed = await readBoundedJson(request, 4096);
  if (!parsed.ok) return NextResponse.json({ error: parsed.status === 413 ? "Request body is too large." : "Invalid JSON." }, { status: parsed.status, headers: { "Cache-Control": "no-store" } });
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return NextResponse.json({ error: "A valid request body is required." }, { status: 400 });
  const body = parsed.value as Record<string, unknown>;
  try {
    if (body.action === "confirm") {
      if (typeof body.token !== "string" || body.token.length < 32 || body.token.length > 100) return NextResponse.json({ error: "Invalid confirmation link." }, { status: 422 });
      const tokenLimit = await enforcePublicApiRateLimit(request, { scope: "event-waitlist-confirmation", identifier: id + ":" + body.token, maxRequests: 5, windowSeconds: 3600, bindToIp: false });
      if (tokenLimit) return tokenLimit;
      return NextResponse.json({ registration: await confirmEventWaitlistOffer(id, body.token) });
    }
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 160 || typeof body.email !== "string" || body.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) || (typeof body.phone === "string" && body.phone.length > 40)) {
      return NextResponse.json({ error: "Provide a valid name and email address. An email address is required for waitlist offers." }, { status: 422 });
    }
    const contactLimit = await enforcePublicApiRateLimit(request, { scope: "event-waitlist-contact", identifier: id + ":" + body.email.trim().toLowerCase(), maxRequests: 3, windowSeconds: 3600, bindToIp: false });
    if (contactLimit) return contactLimit;
    const session = await auth.api.getSession({ headers: await headers() });
    const waitlist = await joinEventWaitlist(id, { name: body.name.trim(), phone: typeof body.phone === "string" ? body.phone.trim() : null, email: body.email.trim().toLowerCase() }, session?.user.id ?? null);
    return NextResponse.json({ waitlist }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = { EVENT_UNAVAILABLE: "Registration is not available for this event.", REGISTRATION_CLOSED: "Registration is closed.", EVENT_HAS_SPACE: "A place is available. Please register normally.", WAITLIST_NOT_AVAILABLE: "This event does not have a waitlist.", WAITLIST_EMAIL_REQUIRED: "An email address is required to receive a waitlist offer.", ALREADY_ON_WAITLIST_OR_REGISTERED: "This attendee is already registered or on the waitlist.", OFFER_INVALID_OR_EXPIRED: "This offer has expired or is no longer valid." };
    return NextResponse.json({ error: messages[code] || "Waitlist request could not be completed." }, { status: ["ALREADY_ON_WAITLIST_OR_REGISTERED", "EVENT_HAS_SPACE", "OFFER_INVALID_OR_EXPIRED"].includes(code) ? 409 : code === "WAITLIST_EMAIL_REQUIRED" ? 422 : 503 });
  }
}
