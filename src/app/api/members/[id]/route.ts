import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateMemberInput } from "@/modules/members/application/types";
import { archiveMember, getMember, updateMember, writeMemberAudit } from "@/modules/members/infrastructure/repository";

export const runtime = "nodejs";

async function currentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  if (!(await hasPermission(user.id, "members", ["read"]))) {
    return NextResponse.json({ error: "You do not have permission to view this member." }, { status: 403 });
  }
  try {
    const canReadNotes = ["super_admin", "church_admin", "pastor"].includes(user.role ?? "");
    const member = await getMember(id, canReadNotes);
    if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 });
    return NextResponse.json({ member });
  } catch {
    return NextResponse.json({ error: "Member profile is unavailable." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(user.id, "members", ["update"]))) {
    return NextResponse.json({ error: "You do not have permission to edit member records." }, { status: 403 });
  }
  const { id } = await context.params;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const validation = validateMemberInput(body);
  if (!validation.value) return NextResponse.json({ errors: validation.errors }, { status: 422 });
  try {
    const member = await updateMember(id, validation.value, user.id);
    if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 });
    await writeMemberAudit(user.id, "member.updated", id);
    return NextResponse.json({ member });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return NextResponse.json({ error: "A member with this email address already exists." }, { status: 409 });
    return NextResponse.json({ error: "Member profile could not be updated." }, { status: 503 });
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(user.id, "members", ["delete"]))) {
    return NextResponse.json({ error: "You do not have permission to archive members." }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    const archived = await archiveMember(id, user.id);
    if (!archived) return NextResponse.json({ error: "Member not found." }, { status: 404 });
    await writeMemberAudit(user.id, "member.archived", id);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Member could not be archived." }, { status: 503 });
  }
}
