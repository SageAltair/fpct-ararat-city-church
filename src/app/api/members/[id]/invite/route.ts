import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { emailDeliveryConfigured } from "@/lib/email/resend";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.user.role !== "super_admin") {
    return NextResponse.json({ error: "Only the super administrator can create portal invitations." }, { status: 403 });
  }
  if (!(await hasPermission(session.user.id, "members", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (!emailDeliveryConfigured()) {
    return NextResponse.json({ error: "Configure RESEND_API_KEY and EMAIL_FROM before sending invitations." }, { status: 503 });
  }

  const { id } = await context.params;
  const memberResult = await databasePool.query(
    "SELECT id, first_name, last_name, email, auth_user_id, member_number FROM app.members WHERE id=$1 AND deleted_at IS NULL",
    [id],
  );
  const member = memberResult.rows[0];
  if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 });
  if (!member.email) return NextResponse.json({ error: "Add an email address to the member record first." }, { status: 422 });
  if (member.auth_user_id) return NextResponse.json({ error: "This member already has a linked account." }, { status: 409 });

  const existing = await databasePool.query(
    'SELECT id, "emailVerified" AS email_verified, role FROM public."user" WHERE lower(email)=lower($1)',
    [member.email],
  );
  if (existing.rows[0]?.email_verified) {
    return NextResponse.json({ error: "A verified account already exists. Use Link verified account instead." }, { status: 409 });
  }
  if (existing.rows[0]?.role && existing.rows[0].role !== "member") {
    return NextResponse.json({ error: "An unverified account exists with an elevated role. Ask the super administrator to review it." }, { status: 409 });
  }

  try {
    let userId: string;
    if (existing.rows[0]) {
      userId = existing.rows[0].id;
      await databasePool.query('UPDATE public."user" SET role=COALESCE(role,\'member\') WHERE id=$1', [userId]);
    } else {
      const created = await auth.api.createUser({
        body: {
          email: member.email,
          name: [member.first_name, member.last_name].join(" "),
          role: "member",
          password: randomBytes(32).toString("base64url"),
        },
        headers: requestHeaders,
      });
      userId = created.user.id;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    await auth.api.requestPasswordReset({
      body: { email: member.email, redirectTo: new URL("/reset-password", appUrl).toString() },
      headers: requestHeaders,
    });
    await auth.api.sendVerificationEmail({
      body: { email: member.email, callbackURL: new URL("/login", appUrl).toString() },
      headers: requestHeaders,
    });
    await databasePool.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_sent','member',$2,$3::jsonb)",
      [session.user.id, id, JSON.stringify({ member_number: member.member_number, user_id: userId })],
    );
    return NextResponse.json({
      success: true,
      message: "Portal account invitation requested. The member must set a password and verify the email before signing in.",
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Invitation could not be sent. The account can be safely retried from this page.",
    }, { status: 502 });
  }
}
