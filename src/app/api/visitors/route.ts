import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateVisitorInput } from "@/modules/visitors/application/types";
import { createVisitor, listVisitors } from "@/modules/visitors/infrastructure/repository";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["read"]))) return NextResponse.json({ error: "You cannot view visitor records." }, { status: 403 });
  const status = request.nextUrl.searchParams.get("status") ?? "all";
  const followUp = request.nextUrl.searchParams.get("followUp") ?? "all";
  if (!["all", "new", "contacted", "connected", "converted", "archived"].includes(status)) return NextResponse.json({ error: "Invalid visitor status." }, { status: 400 });
  if (!["all", "due"].includes(followUp)) return NextResponse.json({ error: "Invalid follow-up filter." }, { status: 400 });
  try {
    return NextResponse.json({ visitors: await listVisitors(request.nextUrl.searchParams.get("q") ?? "", status, followUp) });
  } catch {
    return NextResponse.json({ error: "Visitor registry is unavailable." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["create"]))) return NextResponse.json({ error: "You cannot register visitors." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const validation = validateVisitorInput(body);
  if (!validation.value) return NextResponse.json({ errors: validation.errors }, { status: 422 });
  try {
    const visitor = await createVisitor(validation.value, session.user.id);
    return NextResponse.json({ visitor }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return NextResponse.json({ error: "A visitor with this email already exists." }, { status: 409 });
    return NextResponse.json({ error: "Visitor could not be registered." }, { status: 503 });
  }
}
