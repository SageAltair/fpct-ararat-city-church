import type { PoolClient } from "pg";
import {
  isPermanentResendBounce,
  isResendProviderSuppression,
  isResendComplaintSuppression,
  getResendClickHost,
  getResendEventRecipient,
  getResendEventOccurredAt,
  type ResendCampaignEvent,
} from "./resend-webhook";

export async function persistResendCampaignEvent(
  client: PoolClient,
  event: ResendCampaignEvent,
  eventId: string,
): Promise<{ duplicate: boolean; matched: number }> {
  const recipientEmail = getResendEventRecipient(event.data.to);
  if (!recipientEmail) throw new Error("A valid event recipient is required.");
  const suppressionReason = isPermanentResendBounce(event)
    ? "hard_bounce"
    : isResendProviderSuppression(event)
      ? "provider_suppression"
      : null;
  const revokeConsent = event.type === "email.complained" || isResendComplaintSuppression(event);

  // All table access and the complete event transaction live inside a
  // SECURITY DEFINER function. The webhook login has EXECUTE only.
  const result = await client.query<{ duplicate: boolean; matched: number }>(
    "SELECT duplicate, matched FROM app.persist_resend_campaign_event($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      eventId,
      event.data.email_id,
      event.type,
      getResendEventOccurredAt(event),
      getResendClickHost(event),
      recipientEmail,
      suppressionReason,
      revokeConsent,
    ],
  );
  if (!result.rows[0]) throw new Error("Webhook persistence function returned no result.");
  return result.rows[0];
}
