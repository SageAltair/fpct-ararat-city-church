import { NextRequest, NextResponse } from "next/server";
import { databasePool } from "@/lib/auth";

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

  try {
    const result = await databasePool.query(
      "SELECT id, auth_user_id FROM app.members WHERE lower(trim(email))=lower(trim($1)) AND membership_status='active' AND deleted_at IS NULL LIMIT 2",
      [email],
    );
    if (result.rowCount !== 1) {
      return NextResponse.json({
        eligible: false,
        error: "Hatukuweza kuthibitisha rekodi halali ya ushirika kwa barua pepe hii. Hakiki anuani iliyo kwenye rekodi za kanisa au wasiliana na ofisi. / We could not confirm an eligible church membership record for this email. Check the address recorded by the church office or contact them for help.",
      }, { status: 200 });
    }
    if (result.rows[0].auth_user_id) {
      return NextResponse.json({
        eligible: false,
        error: "Hatukuweza kuthibitisha rekodi halali ya ushirika kwa barua pepe hii. Hakiki anuani iliyo kwenye rekodi za kanisa au wasiliana na ofisi. / We could not confirm an eligible church membership record for this email. Check the address recorded by the church office or contact them for help.",
      }, { status: 200 });
    }
    return NextResponse.json({ eligible: true });
  } catch {
    return NextResponse.json({ eligible: false, error: "Registration is temporarily unavailable. Please try again later." }, { status: 503 });
  }
}
