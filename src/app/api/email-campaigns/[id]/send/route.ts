import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { readBoundedJson } from "@/lib/security/read-bounded-json";
import { emailCampaignsEnabled, emailDeliveryConfigured } from "@/lib/email/resend";
import { CampaignDeliveryError, deliverEmailCampaign } from "@/modules/communication/application/deliver-email-campaign";
import { persistOperationalFailure } from "@/lib/observability/operational-events";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "email_campaigns", ["queue"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (!emailDeliveryConfigured()) {
    return NextResponse.json({ error: "Email delivery is not configured. Configure SMTP or Resend first." }, { status: 503 });
  }
  if (!emailCampaignsEnabled()) {
    return NextResponse.json({ error: "Campaign sending is disabled until unsubscribe, provider tracking and consent checks are verified." }, { status: 503 });
  }

  let retryUncertain = false;
  if (request.body) {
    const parsed = await readBoundedJson(request, 1024);
    if (!parsed.ok) return NextResponse.json({ error: "Invalid delivery options." }, { status: parsed.status });
    if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
      return NextResponse.json({ error: "Invalid delivery options." }, { status: 422 });
    }
    const body = parsed.value as Record<string, unknown>;
    if (body.retryUncertain !== undefined && typeof body.retryUncertain !== "boolean") {
      return NextResponse.json({ error: "Invalid delivery options." }, { status: 422 });
    }
    retryUncertain = body.retryUncertain === true;
  }
  if (retryUncertain && !(await hasPermission(session.user.id, "email_campaigns", ["retry_uncertain"]))) {
    return NextResponse.json({ error: "Only a super administrator may authorize a retry with an uncertain delivery result." }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  try {
    return NextResponse.json(await deliverEmailCampaign(id, session.user.id, undefined, { retryUncertain }));
  } catch (error) {
    if (error instanceof CampaignDeliveryError) return NextResponse.json({ error: error.message }, { status: error.status });
    await persistOperationalFailure({ event: "email_campaign_delivery_failed", operation: "campaign_execution" });
    return NextResponse.json({ error: "Campaign delivery failed. Check delivery records before retrying." }, { status: 502 });
  }
}
