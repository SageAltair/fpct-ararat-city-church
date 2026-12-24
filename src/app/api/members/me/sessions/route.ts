import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { recordMemberAudit } from "@/modules/members/infrastructure/audit";
export const runtime = "nodejs";
async function context() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || !(await hasPermission(session.user.id, "members", ["read_own"]))) return null;
  return { requestHeaders, session };
}
export async function GET() {
  const ctx = await context();
  if (!ctx) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  try {
    const rows = await auth.api.listSessions({ headers: ctx.requestHeaders });
    return NextResponse.json({ sessions: rows.map((s) => ({
      id: s.id, createdAt: s.createdAt, updatedAt: s.updatedAt, expiresAt: s.expiresAt,
      ipAddress: s.ipAddress ?? null, userAgent: s.userAgent ?? null, current: s.id === ctx.session.session.id,
    })) });
  } catch { return NextResponse.json({ error: "Sessions could not be loaded." }, { status: 503 }); }
}
export async function DELETE(request: NextRequest) {
  const ctx = await context();
  if (!ctx) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const id = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).sessionId : null;
  if (typeof id !== "string" || !id || id === ctx.session.session.id) return NextResponse.json({ error: "Choose another active session." }, { status: 422 });
  try {
    const rows = await auth.api.listSessions({ headers: ctx.requestHeaders });
    const target = rows.find((s) => s.id === id);
    if (!target) return NextResponse.json({ error: "Session not found." }, { status: 404 });
    await auth.api.revokeSession({ headers: ctx.requestHeaders, body: { token: target.token } });
    try {
      const member = await databasePool.query("SELECT id FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1", [ctx.session.user.id]);
      await recordMemberAudit(null, ctx.session.user.id, "member.session_revoked", member.rows[0]?.id ?? null, { session_id: target.id, current_session: false });
    } catch (auditError) { console.error("Failed to audit member session revocation", auditError); }
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "Session could not be revoked." }, { status: 503 }); }
}
