import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateFollowUpInput } from "@/modules/visitors/application/types";
import { addVisitorFollowUp } from "@/modules/visitors/infrastructure/repository";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["update"]))) return NextResponse.json({ error: "You cannot record visitor follow-ups." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const validation = validateFollowUpInput(body);
  if (!validation.value) return NextResponse.json({ errors: validation.errors }, { status: 422 });
  try {
    const result = await addVisitorFollowUp((await context.params).id, validation.value, session.user.id);
    if (!result) return NextResponse.json({ error: "Visitor not found." }, { status: 404 });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "CONTACT_CONSENT_REQUIRED") return NextResponse.json({ error: "Contact consent has not been recorded. Only an in-person follow-up can be logged until permission is given." }, { status: 409 });
    if (error instanceof Error && error.message === "VISITOR_CLOSED") return NextResponse.json({ error: "Follow-ups cannot be added to converted or archived visitors." }, { status: 409 });
    return NextResponse.json({ error: "Follow-up could not be saved." }, { status: 503 });
  }
}
