import { NextResponse } from "next/server";
import { persistOperationalFailure } from "@/lib/observability/operational-events";
import { readBoundedRawBody, verifyResendWebhook } from "@/lib/email/resend-webhook";
import { persistResendCampaignEvent } from "@/lib/email/persist-resend-event";
import { getEmailWebhookDatabasePool } from "@/lib/email/webhook-database";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.RESEND_WEBHOOK_SECRET) return NextResponse.json({ error: "Webhook verification is not configured." }, { status: 503 });
  const body = await readBoundedRawBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid webhook request body." }, { status: body.status });
  let event;
  try {
    event = verifyResendWebhook(body.raw, request.headers, process.env.RESEND_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ error: "Webhook signature or payload is invalid." }, { status: 400 });
  }
  const eventId = request.headers.get("svix-id");
  if (!eventId) return NextResponse.json({ error: "Webhook event ID is required." }, { status: 400 });

  let client;
  try {
    client = await getEmailWebhookDatabasePool().connect();
  } catch {
    await persistOperationalFailure({ event: "email_webhook_failed", operation: "database_connect" });
    return NextResponse.json({ error: "Webhook persistence is not configured." }, { status: 503 });
  }

  try {
    const result = await persistResendCampaignEvent(client, event, eventId);
    return NextResponse.json({ received: true, duplicate: result.duplicate, ...(result.duplicate ? {} : { matched: result.matched }) });
  } catch {
    await persistOperationalFailure({ event: "email_webhook_failed", operation: "persist_event" });
    return NextResponse.json({ error: "Could not persist webhook event." }, { status: 500 });
  } finally {
    client.release();
  }
}
