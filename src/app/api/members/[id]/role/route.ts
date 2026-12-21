import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";

export const runtime = "nodejs";
const allowedRoles = ["member", "pastor", "secretary", "church_admin", "ministry_leader", "finance_officer", "media_editor", "super_admin"] as const;
type Context = { params: Promise<{ id: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, context: Context) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.user.role !== "super_admin") return NextResponse.json({ error: "Only the super administrator can assign account roles." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A role selection is required." }, { status: 400 });
  }
  const role = (body as { role?: unknown }).role;
  if (typeof role !== "string" || !allowedRoles.includes(role as typeof allowedRoles[number])) {
    return NextResponse.json({ error: "Choose a valid church role." }, { status: 422 });
  }

  const { id } = await context.params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Member not found." }, { status: 404 });

  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const member = await client.query<{ auth_user_id: string | null; membership_status: string }>(
      "SELECT auth_user_id, membership_status FROM app.members WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
      [id],
    );
    const targetUserId = member.rows[0]?.auth_user_id;
    if (!targetUserId) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "This member does not have a linked portal account." }, { status: 409 });
    }
    if (member.rows[0].membership_status !== "active" && role !== "member") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Only active members can be assigned elevated church roles." }, { status: 409 });
    }
    if (targetUserId === session.user.id) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "You cannot change your own role." }, { status: 409 });
    }

    const target = await client.query<{ role: string | null }>(
      'SELECT role FROM public."user" WHERE id=$1 FOR UPDATE',
      [targetUserId],
    );
    if (!target.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Linked account not found." }, { status: 404 });
    }

    // Serialize all role changes before checking the last-super-admin invariant.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('fpct:last-super-admin-role'))");
    if (target.rows[0].role === "super_admin" && role !== "super_admin") {
      const admins = await client.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM public."user" WHERE role=\'super_admin\'',
      );
      if (admins.rows[0].count <= 1) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "The last super administrator cannot be demoted." }, { status: 409 });
      }
    }

    await client.query('UPDATE public."user" SET role=$1 WHERE id=$2', [role, targetUserId]);
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_role_changed','member',$2,$3::jsonb)",
      [session.user.id, id, JSON.stringify({ target_user_id: targetUserId, previous_role: target.rows[0].role, new_role: role })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ success: true, role });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Member role update failed:", error);
    return NextResponse.json({ error: "The account role could not be updated." }, { status: 503 });
  } finally {
    client.release();
  }
}
