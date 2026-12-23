import { NextRequest, NextResponse } from "next/server";
import { emailDeliveryConfigured } from "@/lib/email/resend";
import { resolvePublicAppUrl } from "@/lib/public-app-url";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ eligible: false, error: "Enter a valid email address." }, { status: 400 });
  }
  const email = typeof body === "object" && body !== null && "email" in body
    ? String((body as { email?: unknown }).email ?? "").trim().toLowerCase()
    : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ eligible: false, error: "Enter a valid email address." }, { status: 400 });
  }

  if (process.env.ALLOW_INITIAL_SIGNUP !== "true") {
    return NextResponse.json({
      eligible: false,
      error: "Usajili wa umma haupatikani kwa sasa. Wasiliana na ofisi ya kanisa. / Public registration is currently unavailable. Contact the church office.",
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (!emailDeliveryConfigured()) {
    return NextResponse.json({
      eligible: false,
      error: "Uthibitishaji wa akaunti haupatikani kwa sasa. Wasiliana na ofisi ya kanisa. / Account verification email is not configured. Contact the church office.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  try {
    resolvePublicAppUrl();
  } catch {
    return NextResponse.json({
      eligible: false,
      error: "Kiungo salama cha akaunti hakijasanidiwa. Wasiliana na ofisi ya kanisa. / The secure account link is not configured. Contact the church office.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  // Do not disclose whether an email belongs to an active member. Better Auth's
  // user creation hook performs the authoritative membership check atomically
  // with sign-up, after the caller has passed the public feature gate.
  return NextResponse.json({ eligible: true }, { headers: { "Cache-Control": "no-store" } });
}
