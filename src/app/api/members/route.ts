import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateMemberInput } from "@/modules/members/application/types";
import { createMember, listMembers } from "@/modules/members/infrastructure/repository";

export const runtime = "nodejs";

async function currentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

export async function GET(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(user.id, "members", ["read"]))) {
    return NextResponse.json({ error: "You do not have permission to view the member registry." }, { status: 403 });
  }
  const search = request.nextUrl.searchParams.get("q") ?? "";
  const status = request.nextUrl.searchParams.get("status") ?? "all";
  if (!["all", "active", "inactive", "transferred", "deceased"].includes(status)) {
    return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
  }
  try {
    return NextResponse.json({ members: await listMembers(search, status) });
  } catch {
    return NextResponse.json({ error: "Member registry is not available. Check database migrations and connection." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(user.id, "members", ["create"]))) {
    return NextResponse.json({ error: "You do not have permission to register members." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const validation = validateMemberInput(body);
  if (!validation.value) return NextResponse.json({ errors: validation.errors }, { status: 422 });
  const canCreatePrivate = ["super_admin", "church_admin", "pastor"].includes(user.role ?? "");
  if (!canCreatePrivate && [validation.value.emergencyContactName, validation.value.emergencyContactPhone, validation.value.notes].some((value) => Boolean(value))) {
    return NextResponse.json({ error: "You do not have permission to add private member information." }, { status: 403 });
  }
  try {
    const member = await createMember(validation.value, user.id);
    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") return NextResponse.json({ error: "A member with this email address already exists." }, { status: 409 });
    return NextResponse.json({ error: "Member could not be saved. Check the database migration and required fields." }, { status: 503 });
  }
}
