import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { updateEmailDraft } from "@/modules/communication/infrastructure/repository";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: { params: Promise<unknown> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "email_campaigns", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const routeParams = await params;
  const id = routeParams && typeof routeParams === "object" && "id" in routeParams
    ? (routeParams as { id?: unknown }).id
    : undefined;
  if (typeof id !== "string") return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    values = body as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (typeof values.title !== "string" || values.title.trim().length < 3 || values.title.length > 180
    || typeof values.subject !== "string" || values.subject.trim().length < 3 || values.subject.length > 200
    || typeof values.body !== "string" || values.body.trim().length < 5 || values.body.length > 20000) {
    return NextResponse.json({ error: "Provide a valid title, subject and message." }, { status: 422 });
  }

  const campaign = await updateEmailDraft(id, values, session.user.id);
  return campaign
    ? NextResponse.json({ campaign })
    : NextResponse.json({ error: "Only untouched draft campaigns can be edited." }, { status: 409 });
}
