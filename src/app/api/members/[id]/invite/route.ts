import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { emailDeliveryConfigured } from "@/lib/email/resend";
import { resolvePublicAppUrl } from "@/lib/public-app-url";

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

  try {
    resolvePublicAppUrl();
  } catch {
    return NextResponse.json({ error: "Invitation links are disabled until FPCT_PUBLIC_APP_URL is set to a publicly reachable HTTPS custom domain." }, { status: 503 });
  }
  const { id } = await context.params;
  const client = await databasePool.connect();
  let memberEmail = "";
  let userId = "";
  let memberNumber = "";
  let wasAlreadyLinked = false;
  let newlyCreatedUserId: string | null = null;

  try {
    // Serialize invitations for one member. A second request waits, then sees
    // the first request's committed link and safely sends a fresh setup email.
    await client.query("BEGIN");
    const memberResult = await client.query(
      "SELECT id, first_name, last_name, email, auth_user_id, member_number, membership_status FROM app.members WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
      [id],
    );
    const member = memberResult.rows[0];
    if (!member) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }
    if (member.membership_status !== "active") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only active members can receive member portal access." }, { status: 409 });
    }
    memberEmail = typeof member.email === "string" ? member.email.trim().toLowerCase() : "";
    if (!memberEmail) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Add an email address to the member record first." }, { status: 422 });
    }

    // Also serialize by normalized email so two different member records
    // cannot concurrently create or claim the same portal account.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [memberEmail]);
    const matchingUsers = await client.query(
      'SELECT id, "emailVerified" AS email_verified, role FROM public."user" WHERE lower(trim(email))=$1 LIMIT 2 FOR UPDATE',
      [memberEmail],
    );
    if (matchingUsers.rows.length > 1) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Multiple portal accounts use this email. Ask the super administrator to resolve the duplicate accounts." }, { status: 409 });
    }

    const existingUser = matchingUsers.rows[0];
    if (member.auth_user_id) {
      if (!existingUser || existingUser.id !== member.auth_user_id || existingUser.role !== "member") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "The linked portal account does not match this member email or role. Ask the super administrator to review it." }, { status: 409 });
      }
      userId = existingUser.id;
      wasAlreadyLinked = true;
    } else if (existingUser?.email_verified) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "A verified account already exists. Use Link verified account instead." }, { status: 409 });
    } else if (existingUser?.role && existingUser.role !== "member") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "An unverified account exists with an elevated role. Ask the super administrator to review it." }, { status: 409 });
    } else if (existingUser) {
      const linkedElsewhere = await client.query(
        "SELECT id FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1 FOR UPDATE",
        [existingUser.id],
      );
      if (linkedElsewhere.rowCount) {
        await client.query("ROLLBACK");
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
      newlyCreatedUserId = userId;
    }

    if (!wasAlreadyLinked) {
      // The member row remains locked through account association. Never mark
      // email verified here; password setup redemption proves mailbox access.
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
    }
    memberNumber = member.member_number;
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Member portal invitation preparation failed:", error);
    let orphanAuditRecorded = false;
    if (newlyCreatedUserId) {
      try {
        await databasePool.query(
          "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_orphaned','member',$2,$3::jsonb)",
          [session.user.id, id, JSON.stringify({ user_id: newlyCreatedUserId, cleanup_required: true, reason: "invitation_preparation_failed" })],
        );
        orphanAuditRecorded = true;
      } catch (auditError) {
        console.error("Could not record orphaned portal account for administrator review:", auditError);
      }
    }
    return NextResponse.json({
      error: newlyCreatedUserId
        ? orphanAuditRecorded
          ? "Invitation preparation failed. A newly created, unlinked portal account has been flagged in the audit history for super administrator review. Do not create another account manually."
          : "Invitation preparation failed after account creation. A newly created, unlinked portal account may remain; ask the super administrator to inspect the matching email before retrying."
        : "The invitation could not be prepared. Retry from this member record.",
    }, { status: 502 });
  } finally {
    client.release();
  }

  try {
    // The configured sendResetPassword callback constructs the church's
    // canonical /reset-password?token=... URL. Do not pass redirectTo here:
    // Better Auth validates it against trusted origins, which can reject a
    // legitimate Preview/staging host even though this server-side callback
    // does not use Better Auth's default redirect URL.
    await auth.api.requestPasswordReset({
      body: { email: memberEmail },
      headers: requestHeaders,
    });
  } catch (error) {
    console.error("Member portal invitation email failed:", error);
    await databasePool.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_failed','member',$2,$3::jsonb)",
      [session.user.id, id, JSON.stringify({ member_number: memberNumber, user_id: userId, reason: "email_delivery_failed" })],
    ).catch(auditError => console.error("Failed invitation audit entry could not be recorded:", auditError));
    return NextResponse.json({
      error: "The account is linked, but the password-setup email could not be sent. Retry from this member record to send a fresh link.",
    }, { status: 502 });
  }

  try {
    await databasePool.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_sent','member',$2,$3::jsonb)",
      [session.user.id, id, JSON.stringify({ member_number: memberNumber, user_id: userId, invitation_resent: wasAlreadyLinked })],
    );
  } catch (error) {
    // Email delivery has already succeeded. Do not report a send failure here:
    // that would encourage a retry and send the member another setup link.
    console.error("Member portal invitation audit logging failed after email delivery:", error);
    return NextResponse.json({
      success: true,
      auditWarning: true,
      message: "The password-setup email was sent, but its audit entry could not be saved. Do not resend unless the member did not receive the email.",
    });
  }

  return NextResponse.json({
    success: true,
    message: "Portal account linked. The member can use the latest password-setup link to create a password and sign in.",
  });
}
