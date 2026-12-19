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
  if (!["super_admin", "church_admin"].includes(session.user.role ?? "")) {
    return NextResponse.json({ error: "Only authorized church administrators can create portal invitations." }, { status: 403 });
  }
  if (!(await hasPermission(session.user.id, "members", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (!emailDeliveryConfigured()) {
    return NextResponse.json({ error: "Configure SMTP delivery or Resend with EMAIL_FROM before sending invitations." }, { status: 503 });
  }

  const { id } = await context.params;
  const memberResult = await databasePool.query(
    "SELECT id, first_name, last_name, email, auth_user_id, member_number, membership_status FROM app.members WHERE id=$1 AND deleted_at IS NULL",
    [id],
  );
  const member = memberResult.rows[0];
  if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 });
  if (member.membership_status !== "active") {
    return NextResponse.json({ error: "Only active members can receive member portal access." }, { status: 409 });
  }
  const memberEmail = typeof member.email === "string" ? member.email.trim().toLowerCase() : "";
  if (!memberEmail) return NextResponse.json({ error: "Add an email address to the member record first." }, { status: 422 });

  try {
    const matchingUsers = await databasePool.query(
      'SELECT id, "emailVerified" AS email_verified, role FROM public."user" WHERE lower(trim(email))=$1 LIMIT 2',
      [memberEmail],
    );
    if (matchingUsers.rows.length > 1) {
      return NextResponse.json({ error: "Multiple portal accounts use this email. Ask the super administrator to resolve the duplicate accounts." }, { status: 409 });
    }

    let userId: string;
    const existingUser = matchingUsers.rows[0];
    if (member.auth_user_id) {
      if (!existingUser || existingUser.id !== member.auth_user_id || existingUser.role !== "member") {
        return NextResponse.json({ error: "The linked portal account does not match this member email or role. Ask the super administrator to review it." }, { status: 409 });
      }
      userId = existingUser.id;
    } else if (existingUser?.email_verified) {
      return NextResponse.json({ error: "A verified account already exists. Use Link verified account instead." }, { status: 409 });
    } else if (existingUser?.role && existingUser.role !== "member") {
      return NextResponse.json({ error: "An unverified account exists with an elevated role. Ask the super administrator to review it." }, { status: 409 });
    } else if (existingUser) {
      const linkedElsewhere = await databasePool.query(
        "SELECT id FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1",
        [existingUser.id],
      );
      if (linkedElsewhere.rowCount) {
        return NextResponse.json({ error: "This portal account is already linked to another member. Ask the super administrator to review it." }, { status: 409 });
      }
      userId = existingUser.id;
    } else {
      const created = await auth.api.createUser({
        body: {
          email: memberEmail,
          name: [member.first_name, member.last_name].join(" "),
          password: randomBytes(32).toString("base64url"),
        },
        headers: requestHeaders,
      });
      userId = created.user.id;
    }

    if (!member.auth_user_id) {
      const client = await databasePool.connect();
      try {
        await client.query("BEGIN");
        // Keep the account unverified until the member redeems the emailed
        // password-setup token. The reset callback confirms mailbox ownership.
        await client.query('UPDATE public."user" SET role=\'member\' WHERE id=$1', [userId]);
        const linked = await client.query(
          "UPDATE app.members SET auth_user_id=$2, updated_by=$3, updated_at=now() WHERE id=$1 AND auth_user_id IS NULL RETURNING id",
          [id, userId, session.user.id],
        );
        if (!linked.rowCount) throw new Error("Member record changed while the invitation was being prepared.");
        await client.query(
          "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_prepared','member',$2,$3::jsonb)",
          [session.user.id, id, JSON.stringify({ member_number: member.member_number, user_id: userId, email_verified_by_admin: false, email_verification_deferred_until_password_setup: true })],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    await auth.api.requestPasswordReset({
      body: { email: memberEmail, redirectTo: new URL("/reset-password", appUrl).toString() },
      headers: requestHeaders,
    });
    await databasePool.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_sent','member',$2,$3::jsonb)",
      [session.user.id, id, JSON.stringify({ member_number: member.member_number, user_id: userId, invitation_resent: Boolean(member.auth_user_id) })],
    );
    return NextResponse.json({
      success: true,
      message: "Portal account linked. The member can use the latest password-setup link to create a password and sign in.",
    });
  } catch (error) {
    console.error("Member portal invitation failed:", error);
    return NextResponse.json({
      error: "The invitation could not be completed. The account link is preserved when already committed; retry from this member record to send a fresh password-setup link.",
    }, { status: 502 });
  }
}
