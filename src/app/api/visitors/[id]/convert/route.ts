import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["convert"])) || !(await hasPermission(session.user.id, "members", ["create"]))) {
    return NextResponse.json({ error: "You do not have permission to convert visitors into members." }, { status: 403 });
  }
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Visitor not found." }, { status: 404 });
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      "SELECT id,first_name,last_name,phone_number,email,preferred_locale,status,converted_member_id FROM app.visitors WHERE id=$1 AND archived_at IS NULL FOR UPDATE",
      [id],
    );
    const visitor = found.rows[0];
    if (!visitor) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Visitor not found." }, { status: 404 }); }
    if (visitor.converted_member_id || visitor.status === "converted") { await client.query("ROLLBACK"); return NextResponse.json({ error: "This visitor has already been converted." }, { status: 409 }); }
    const number = "ACC-" + new Date().getFullYear() + "-" + randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
    const member = await client.query(
      "INSERT INTO app.members (member_number,first_name,last_name,email,phone_number,preferred_locale,membership_status,membership_date,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,'active',CURRENT_DATE,'unknown',$7,$7) RETURNING id,member_number",
      [number,visitor.first_name,visitor.last_name,visitor.email,visitor.phone_number,visitor.preferred_locale,session.user.id],
    );
    await client.query("UPDATE app.visitors SET status='converted',converted_member_id=$2,next_follow_up_at=NULL,updated_by=$3 WHERE id=$1", [id,member.rows[0].id,session.user.id]);
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id,action,resource,resource_id,metadata) VALUES ($1,'visitor.converted','visitor',$2,$3::jsonb)",
      [session.user.id,id,JSON.stringify({ member_id:member.rows[0].id, member_number:member.rows[0].member_number })],
    );
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id,action,resource,resource_id,metadata) VALUES ($1,'member.created_from_visitor','member',$2,$3::jsonb)",
      [session.user.id,member.rows[0].id,JSON.stringify({ visitor_id:id })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ success:true, member:member.rows[0] }, { status:201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as {code?:string}).code === "23505") return NextResponse.json({ error:"A member with this email already exists. Review the existing member record before conversion." }, { status:409 });
    return NextResponse.json({ error:"Visitor conversion failed. No member record was created." }, { status:503 });
  } finally { client.release(); }
}
