import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";

export const runtime = "nodejs";
const userTable = 'public."user"';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!["super_admin", "church_admin"].includes(session.user.role ?? "")) {
    return NextResponse.json({ error: "Only church administrators can link member portal accounts." }, { status: 403 });
  }
  if (!(await hasPermission(session.user.id, "members", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const { id } = await context.params;
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const memberResult = await client.query(
      "SELECT id, email, auth_user_id, member_number, membership_status FROM app.members WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
      [id],
    );
    const member = memberResult.rows[0];
    if (!member) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Member not found." }, { status: 404 }); }
    if (member.membership_status !== "active") { await client.query("ROLLBACK"); return NextResponse.json({ error: "Only active members can be linked to the member portal." }, { status: 409 }); }
    const memberEmail = typeof member.email === "string" ? member.email.trim().toLowerCase() : "";
    if (!memberEmail) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Add the member's email address before linking an account." }, { status: 422 }); }
    if (member.auth_user_id) { await client.query("ROLLBACK"); return NextResponse.json({ error: "This member already has a linked account." }, { status: 409 }); }
    const accountResult = await client.query(
      "SELECT id, role FROM " + userTable + " WHERE lower(trim(email))=$1 AND \"emailVerified\"=true LIMIT 1 FOR UPDATE",
      [memberEmail],
    );
    const account = accountResult.rows[0];
    if (!account) { await client.query("ROLLBACK"); return NextResponse.json({ error: "No verified sign-in account exists for this email. Create and verify the account first." }, { status: 404 }); }
    if (account.role && account.role !== "member") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This account already has an elevated church role and cannot be reassigned as a member." }, { status: 409 });
    }
    const linkedElsewhere = await client.query(
      "SELECT id, member_number FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1 FOR UPDATE",
      [account.id],
    );
    if (linkedElsewhere.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This portal account is already linked to another member record." }, { status: 409 });
    }
    await client.query("UPDATE " + userTable + " SET role='member' WHERE id=$1", [account.id]);
    await client.query("UPDATE app.members SET auth_user_id=$2, updated_by=$3, updated_at=now() WHERE id=$1", [id, account.id, session.user.id]);
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id, action, resource, resource_id, metadata) VALUES ($1,'member.account_linked','member',$2,$3::jsonb)",
      [session.user.id, id, JSON.stringify({ user_id: account.id, member_number: member.member_number })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ success: true, message: "Member portal account linked." });
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: "Account linking failed. Confirm the database migration and email uniqueness." }, { status: 503 });
  } finally {
    client.release();
  }
}
