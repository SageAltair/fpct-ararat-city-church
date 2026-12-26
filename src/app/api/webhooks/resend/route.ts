import { NextResponse } from "next/server";
import { databasePool } from "@/lib/auth";
import { readBoundedRawBody, verifyResendWebhook } from "@/lib/email/resend-webhook";
import { persistResendCampaignEvent, WebhookRollbackError } from "@/lib/email/persist-resend-event";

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

  const client = await databasePool.connect();
  let discardClientError: Error | undefined;
  try {
    const result = await persistResendCampaignEvent(client, event, eventId);
    return NextResponse.json({ received: true, duplicate: result.duplicate, ...(result.duplicate ? {} : { matched: result.matched }) });
  } catch (error) {
    if (error instanceof WebhookRollbackError) discardClientError = error;
    console.error("Resend webhook persistence failed", error);
    return NextResponse.json({ error: "Could not persist webhook event." }, { status: 500 });
  } finally {
    client.release(discardClientError);
  }
}
