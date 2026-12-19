import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { archiveVisitor, getVisitor, updateVisitor } from "@/modules/visitors/infrastructure/repository";
import { isValidVisitorDate, visitorSources, visitorStatuses } from "@/modules/visitors/application/types";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["read"]))) return NextResponse.json({ error: "You cannot view visitor records." }, { status: 403 });
  try {
    const visitor = await getVisitor((await context.params).id);
    return visitor ? NextResponse.json({ visitor }) : NextResponse.json({ error: "Visitor not found." }, { status: 404 });
  } catch { return NextResponse.json({ error: "Visitor profile is unavailable." }, { status: 503 }); }
}

export async function PATCH(request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["update"]))) return NextResponse.json({ error: "You cannot update visitor records." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid visitor update." }, { status: 422 });
  const data = body as Record<string, unknown>;
  const allowed = ["firstName","lastName","phoneNumber","email","source","status","preferredLocale","consentToContact","assignedTo","nextFollowUpAt","notes"];
  if (!Object.keys(data).length || Object.keys(data).some((key) => !allowed.includes(key))) return NextResponse.json({ error: "Unsupported or empty update." }, { status: 422 });
  for (const key of ["firstName","lastName","phoneNumber","email","source","status","preferredLocale","assignedTo","nextFollowUpAt","notes"]) {
    if (data[key] !== undefined && data[key] !== null && typeof data[key] !== "string") return NextResponse.json({ error: key + " must be text." }, { status: 422 });
  }
  if (data.firstName !== undefined && !(data.firstName as string).trim()) return NextResponse.json({ error: "First name cannot be empty." }, { status: 422 });
  if (data.lastName !== undefined && !(data.lastName as string).trim()) return NextResponse.json({ error: "Last name cannot be empty." }, { status: 422 });
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email))) return NextResponse.json({ error: "Enter a valid email." }, { status: 422 });
  if (data.phoneNumber && !/^\+?[0-9 ()-]{7,32}$/.test(String(data.phoneNumber))) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 422 });
  if (data.source && !(visitorSources as readonly string[]).includes(String(data.source))) return NextResponse.json({ error: "Invalid visitor source." }, { status: 422 });
  if (data.status && (!(visitorStatuses as readonly string[]).includes(String(data.status)) || ["converted", "archived"].includes(String(data.status)))) return NextResponse.json({ error: "Use the dedicated conversion or archive action for this status." }, { status: 422 });
  if (data.preferredLocale && !["sw","en"].includes(String(data.preferredLocale))) return NextResponse.json({ error: "Invalid preferred language." }, { status: 422 });
  if (data.consentToContact !== undefined && typeof data.consentToContact !== "boolean") return NextResponse.json({ error: "Contact consent must be true or false." }, { status: 422 });
  if (data.nextFollowUpAt && !isValidVisitorDate(String(data.nextFollowUpAt))) return NextResponse.json({ error: "Follow-up date must be a valid calendar date in YYYY-MM-DD format." }, { status: 422 });
  const id = (await context.params).id;
  try {
    const update = {
      ...data,
      firstName: typeof data.firstName === "string" ? data.firstName.trim() : undefined,
      lastName: typeof data.lastName === "string" ? data.lastName.trim() : undefined,
      email: typeof data.email === "string" ? data.email.trim().toLowerCase() : undefined,
      assignProvided: Object.prototype.hasOwnProperty.call(data, "assignedTo"),
      nextDateProvided: Object.prototype.hasOwnProperty.call(data, "nextFollowUpAt"),
    };
    const visitor = await updateVisitor(id, update, session.user.id);
    if (!visitor) return NextResponse.json({ error: "Visitor not found." }, { status: 404 });
    return NextResponse.json({ visitor });
  } catch {
    return NextResponse.json({ error: "Visitor could not be updated. Check email uniqueness and assigned user." }, { status: 503 });
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["delete"]))) return NextResponse.json({ error: "You cannot archive visitor records." }, { status: 403 });
  const id = (await context.params).id;
  try {
    if (!(await archiveVisitor(id, session.user.id))) return NextResponse.json({ error: "Visitor not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "Visitor could not be archived." }, { status: 503 }); }
}
