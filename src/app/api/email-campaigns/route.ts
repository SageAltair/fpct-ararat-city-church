import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { createEmailDraft, listEmailCampaigns } from "@/modules/communication/infrastructure/repository";

export const runtime = "nodejs";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "email_campaigns", ["read"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  return NextResponse.json({ campaigns: await listEmailCampaigns() });
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "email_campaigns", ["create"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid campaign." }, { status: 422 });
  const values = body as Record<string, unknown>;
  if (typeof values.title !== "string" || values.title.trim().length < 3 || values.title.length > 180
    || typeof values.subject !== "string" || values.subject.trim().length < 3 || values.subject.length > 200
    || typeof values.body !== "string" || values.body.trim().length < 5 || values.body.length > 20000) {
    return NextResponse.json({ error: "Provide a valid title, subject and message within the allowed lengths." }, { status: 422 });
  }
  try {
    return NextResponse.json({ campaign: await createEmailDraft(values, session.user.id), delivery: "not_configured" }, { status: 201 });
  } catch (error) {
    console.error("Email campaign draft could not be saved", error);
    return NextResponse.json({ error: "Email campaign draft could not be saved." }, { status: 503 });
  }
}
