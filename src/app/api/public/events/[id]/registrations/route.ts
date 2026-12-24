import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { registerForEvent } from "@/modules/events/infrastructure/repository";
import { enforcePublicApiRateLimit } from "@/lib/security/public-api-rate-limit";
import { readBoundedJson } from "@/lib/security/read-bounded-json";
export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  const ipLimit = await enforcePublicApiRateLimit(request, { scope: "event-registration-ip", identifier: id, maxRequests: 5, windowSeconds: 60 });
  if (ipLimit) return ipLimit;
  const parsed = await readBoundedJson(request, 4096);
  if (!parsed.ok) return NextResponse.json({ error: parsed.status === 413 ? "Request body is too large." : "Invalid JSON." }, { status: parsed.status, headers: { "Cache-Control": "no-store" } });
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return NextResponse.json({ error: "A valid request body is required." }, { status: 400 });
  const body = parsed.value as Record<string, unknown>;
  if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 160 || (typeof body.phone === "string" && body.phone.length > 40) || (typeof body.email === "string" && (body.email.length > 254 || Boolean(body.email.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()))) || !(typeof body.phone === "string" && body.phone.trim()) && !(typeof body.email === "string" && body.email.trim())) {
    return NextResponse.json({ error: "Provide a valid attendee name and contact details." }, { status: 422 });
  }
  const contact = typeof body.email === "string" && body.email.trim()
    ? body.email.trim().toLowerCase()
    : typeof body.phone === "string" ? body.phone.replace(/[^0-9+]/g, "") : "";
  const contactLimit = await enforcePublicApiRateLimit(request, { scope: "event-registration-contact", identifier: id + ":" + contact, maxRequests: 3, windowSeconds: 3600, bindToIp: false });
  if (contactLimit) return contactLimit;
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
