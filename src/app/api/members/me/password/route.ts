import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { recordMemberAudit } from "@/modules/members/infrastructure/audit";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || !(await hasPermission(session.user.id, "members", ["read_own"]))) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const data = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const currentPassword = data.currentPassword, newPassword = data.newPassword;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) return NextResponse.json({ error: "Password must be between 12 and 128 characters." }, { status: 422 });
  if (currentPassword === newPassword) return NextResponse.json({ error: "Choose a different password." }, { status: 422 });
  try {
    await auth.api.changePassword({ headers: requestHeaders, body: { currentPassword, newPassword, revokeOtherSessions: true } });
  } catch (error) {
    const code = (error as { body?: { code?: string } }).body?.code;
    return NextResponse.json({ error: code === "INVALID_PASSWORD" || code === "INVALID_CURRENT_PASSWORD" ? "Current password is incorrect." : "Password could not be changed." }, { status: 400 });
  }
  try {
    const member = await databasePool.query("SELECT id FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1", [session.user.id]);
    await recordMemberAudit(null, session.user.id, "member.password_changed", member.rows[0]?.id ?? null, { other_sessions_revoked: true });
  } catch (auditError) { console.error("Failed to audit member password change", auditError); }
  return NextResponse.json({ success: true });
}
