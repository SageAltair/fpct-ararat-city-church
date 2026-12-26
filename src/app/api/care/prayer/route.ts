import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { createPrayerRequest, listPrayerRequests } from "@/modules/care/infrastructure/repository";
import { recordCareAccess } from "@/modules/care/infrastructure/audit";
import { readBoundedJson } from "@/lib/security/read-bounded-json";

export const runtime = "nodejs";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const canReadAll = await hasPermission(session.user.id, "prayer_requests", ["read"]);
  const canReadOwn = await hasPermission(session.user.id, "prayer_requests", ["read_own"]);
  if (!canReadAll && !canReadOwn) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  try {
    const ownOnly = !canReadAll;
    const requests = await listPrayerRequests(
      ownOnly ? session.user.id : undefined,
      canReadAll && session.user.role === "church_admin" ? "leadership" : undefined,
    );
    await recordCareAccess(session.user.id, "prayer_requests", {
      access_scope: ownOnly ? "own_requests" : "authorized_staff",
      records_returned: requests.length,
    });
    return NextResponse.json({ requests }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Prayer requests unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "prayer_requests", ["create"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const parsed = await readBoundedJson(request, 8192);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.status === 413 ? "Request body is too large." : "Invalid JSON." },
      { status: parsed.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "A valid request body is required." }, { status: 400 });
  }

  const body = parsed.value as Record<string, unknown>;
  const confidentiality = body.confidentiality ?? "pastoral";
  if (
    typeof body.subject !== "string" || body.subject.trim().length < 2 || body.subject.length > 160 ||
    typeof body.requestText !== "string" || body.requestText.trim().length < 5 || body.requestText.length > 5000 ||
    (confidentiality !== "pastoral" && confidentiality !== "leadership")
  ) {
    return NextResponse.json({ error: "Provide a subject and prayer request. Maximum 5,000 characters." }, { status: 422 });
  }

  try {
    const requestRecord = await createPrayerRequest({
      subject: body.subject,
      requestText: body.requestText,
      confidentiality,
      requesterName: session.user.role === "member"
        ? undefined
        : typeof body.requesterName === "string" ? body.requesterName : undefined,
    }, session.user.id);
    return NextResponse.json({ request: requestRecord }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Prayer request could not be saved. A linked member profile or requester name is required." },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }
}
