import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";

export const runtime = "nodejs";

async function memberSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  if (!(await hasPermission(session.user.id, "members", ["read_own"]))) return null;
  return session;
}

export async function GET() {
  const session = await memberSession();
  if (!session) return NextResponse.json({ error: "A linked member account is required." }, { status: 403 });
  try {
    const result = await databasePool.query(
      "SELECT id, member_number, first_name, middle_name, last_name, preferred_name, email, phone_number, " +
      "to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth, address_line, ward, district, region, preferred_locale, " +
      "membership_status, to_char(membership_date, 'YYYY-MM-DD') AS membership_date, baptism_status, email_communications_consent, email_consent_at, " +
      "to_char(baptism_date, 'YYYY-MM-DD') AS baptism_date, ministry_interests " +
      "FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1",
      [session.user.id],
    );
    if (!result.rows[0]) return NextResponse.json({ error: "No member record is linked to this account." }, { status: 404 });
    return NextResponse.json({ member: result.rows[0] });
  } catch {
    return NextResponse.json({ error: "Member profile is unavailable." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await memberSession();
  if (!session || !(await hasPermission(session.user.id, "members", ["update_own"]))) {
    return NextResponse.json({ error: "A linked member account with profile access is required." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid profile data." }, { status: 422 });
  const data = body as Record<string, unknown>;
  const allowed = ["preferred_name", "phone_number", "address_line", "ward", "district", "region", "preferred_locale"];
  const consent = data.email_communications_consent;
  if (consent !== undefined && typeof consent !== "boolean") return NextResponse.json({ error: "Email preference must be true or false." }, { status: 422 });
  if (Object.keys(data).length === 0 || Object.keys(data).some((key) => !allowed.includes(key) && key !== "email_communications_consent")) {
    return NextResponse.json({ error: "Submit at least one permitted profile field." }, { status: 422 });
  }
  const values = allowed.map((key) => data[key] === undefined ? null : data[key]);
  if (values.some((value) => value !== null && (typeof value !== "string" || value.length > 180))) {
    return NextResponse.json({ error: "Profile values must be short text." }, { status: 422 });
  }
  if (values[6] !== null && !["sw", "en"].includes(String(values[6]))) {
    return NextResponse.json({ error: "Preferred language must be sw or en." }, { status: 422 });
  }

  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "UPDATE app.members SET preferred_name=COALESCE($2, preferred_name), phone_number=COALESCE($3, phone_number), " +
      "address_line=COALESCE($4, address_line), ward=COALESCE($5, ward), district=COALESCE($6, district), " +
      "region=COALESCE($7, region), preferred_locale=COALESCE($8, preferred_locale), " +
      "email_communications_consent=COALESCE($9, email_communications_consent), " +
      "email_consent_at=CASE WHEN $9 IS NULL THEN email_consent_at WHEN $9 THEN now() ELSE NULL END, " +
      "email_consent_source=CASE WHEN $9 IS NULL THEN email_consent_source ELSE 'member_portal' END, updated_by=$1, updated_at=now() " +
      "WHERE auth_user_id=$1 AND deleted_at IS NULL " +
      "RETURNING id, member_number, preferred_name, phone_number, address_line, ward, district, region, preferred_locale, email_communications_consent, email_consent_at",
      [session.user.id, ...values, consent === undefined ? null : consent],
    );
    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "No member record is linked to this account." }, { status: 404 });
    }
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id, action, resource, resource_id, metadata) " +
      "VALUES ($1, 'member.self_profile_updated', 'member', $2, $3::jsonb)",
      [session.user.id, result.rows[0].id, JSON.stringify({ member_number: result.rows[0].member_number, fields: Object.keys(data) })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ member: result.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    return NextResponse.json({ error: "Profile could not be updated." }, { status: 503 });
  } finally {
    client.release();
  }
}
