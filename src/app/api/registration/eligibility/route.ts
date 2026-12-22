import { NextRequest, NextResponse } from "next/server";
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

  // Do not disclose whether an email belongs to an active member. Better Auth's
  // user creation hook performs the authoritative membership check atomically
  // with sign-up, after the caller has passed this public feature gate.
  return NextResponse.json({ eligible: true }, { headers: { "Cache-Control": "no-store" } });
}
