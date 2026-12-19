import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Sign in before linking your church record." }, { status: 401 });

  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const accountResult = await client.query(
      'SELECT id, email, "emailVerified" AS email_verified, role FROM public."user" WHERE id=$1 FOR UPDATE',
      [session.user.id],
    );
    const account = accountResult.rows[0];
    if (!account || !account.email_verified) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Verify your sign-in email before linking your church record." }, { status: 403 });
    }
    if (account.role !== "member") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This self-service link is only available to member accounts. Contact the church office." }, { status: 403 });
    }
    const existingLink = await client.query(
      "SELECT id, member_number FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1",
      [account.id],
    );
    if (existingLink.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ success: true, alreadyLinked: true, memberNumber: existingLink.rows[0].member_number });
    }
    const matches = await client.query(
      "SELECT id, member_number, auth_user_id FROM app.members WHERE lower(trim(email))=lower(trim($1)) AND membership_status='active' AND deleted_at IS NULL FOR UPDATE",
      [account.email],
    );
    if (matches.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "No active church record matches this verified email. Check the email on your church record or contact the church office." }, { status: 404 });
    }
    if (matches.rowCount !== 1) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "More than one active church record uses this email. The church office must resolve the duplicate before linking." }, { status: 409 });
    }
    const member = matches.rows[0];
    if (member.auth_user_id) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This church record is already linked to an account. Contact the church office if you believe this is incorrect." }, { status: 409 });
    }
    const linked = await client.query(
      "UPDATE app.members SET auth_user_id=$2, updated_by=$2, updated_at=now() WHERE id=$1 AND auth_user_id IS NULL RETURNING id",
      [member.id, account.id],
    );
    if (!linked.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This church record was linked by another account. Contact the church office." }, { status: 409 });
    }
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.self_account_linked','member',$2,$3::jsonb)",
      [account.id, member.id, JSON.stringify({ member_number: member.member_number, verified_email: account.email })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ success: true, memberNumber: member.member_number });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    return NextResponse.json({ error: "Account linking could not be completed. Try again or contact the church office." }, { status: 503 });
  } finally {
    client.release();
  }
}
