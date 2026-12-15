import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";

export const runtime = "nodejs";
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function authorized() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { session: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!(await hasPermission(session.user.id, "reports", ["manage_recipients"]))) {
    return { session: null, response: NextResponse.json({ error: "You cannot manage report recipients." }, { status: 403 }) };
  }
  return { session, response: null };
}

export async function GET() {
  const access = await authorized();
  if (access.response) return access.response;
  const result = await databasePool.query(
    "SELECT id,recipient_email,display_name,is_active,created_at,updated_at FROM app.report_email_recipients ORDER BY is_active DESC,recipient_email ASC"
  );
  return NextResponse.json({ recipients: result.rows }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const access = await authorized();
  if (access.response) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 100) : "";
  if (!validEmail.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 422 });
  }
  try {
    const result = await databasePool.query(
      `INSERT INTO app.report_email_recipients(recipient_email,display_name,is_active,created_by,updated_by)
       VALUES($1,$2,true,$3,$3)
       ON CONFLICT (lower(recipient_email)) DO UPDATE SET display_name=EXCLUDED.display_name,is_active=true,updated_by=EXCLUDED.updated_by,updated_at=now()
       RETURNING id,recipient_email,display_name,is_active,created_at,updated_at`,
      [email, displayName || null, access.session!.user.id]
    );
    return NextResponse.json({ recipient: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Unable to save report recipient", error);
    return NextResponse.json({ error: "Could not save this recipient." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const access = await authorized();
  if (access.response) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.id !== "string" || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "A recipient ID and active status are required." }, { status: 422 });
  }
  const result = await databasePool.query(
    "UPDATE app.report_email_recipients SET is_active=$2,updated_by=$3,updated_at=now() WHERE id=$1 RETURNING id,recipient_email,display_name,is_active,created_at,updated_at",
    [body.id, body.isActive, access.session!.user.id]
  );
  if (!result.rowCount) return NextResponse.json({ error: "Recipient not found." }, { status: 404 });
  return NextResponse.json({ recipient: result.rows[0] });
}
