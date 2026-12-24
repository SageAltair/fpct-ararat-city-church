import { NextRequest, NextResponse } from "next/server";
import { emailDeliveryConfigured } from "@/lib/email/resend";
import { resolvePublicAppUrl } from "@/lib/public-app-url";
import { enforcePublicApiRateLimit } from "@/lib/security/public-api-rate-limit";
import { readBoundedJson } from "@/lib/security/read-bounded-json";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const ipLimit = await enforcePublicApiRateLimit(request, { scope: "registration-eligibility-ip", identifier: "preflight", maxRequests: 5, windowSeconds: 60 });
  if (ipLimit) return ipLimit;

  const parsed = await readBoundedJson(request, 2048);
  if (!parsed.ok) return NextResponse.json({ eligible: false, error: parsed.status === 413 ? "Request body is too large." : "Enter a valid email address." }, { status: parsed.status, headers: { "Cache-Control": "no-store" } });
  const email = typeof parsed.value === "object" && parsed.value !== null && "email" in parsed.value
    ? String((parsed.value as { email?: unknown }).email ?? "").trim().toLowerCase()
    : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ eligible: false, error: "Enter a valid email address." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const contactLimit = await enforcePublicApiRateLimit(request, { scope: "registration-eligibility-email", identifier: email, maxRequests: 3, windowSeconds: 3600, bindToIp: false });
  if (contactLimit) return contactLimit;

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
