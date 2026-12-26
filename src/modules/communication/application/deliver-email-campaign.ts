import type { PoolClient } from "pg";
import { databasePool } from "@/lib/auth";
import { tryAcquirePostgresTransactionLock } from "@/lib/postgres-lock";
import { sendChurchEmail, escapeEmailHtml, emailDeliverySupportsIdempotency } from "@/lib/email/resend";
import { isAmbiguousDeliveryFailure } from "./delivery-policy";
import { createEmailUnsubscribeUrl } from "@/lib/email/unsubscribe";
import { persistOperationalFailure } from "@/lib/observability/operational-events";

export class CampaignDeliveryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "CampaignDeliveryError";
  }
}

type Sender = typeof sendChurchEmail;

export async function deliverEmailCampaign(
  campaignId: string,
  actorId: string,
  sender: Sender = sendChurchEmail,
  options: { retryUncertain?: boolean } = {},
) {
  const lockClient = await databasePool.connect();
  let lockTransactionOpen = false;
  let lockWorkCompleted = false;
  let lockClientDiscard: Error | undefined;
  let businessClient: PoolClient | undefined;
  const idempotentProvider = sender === sendChurchEmail ? emailDeliverySupportsIdempotency() : true;

  try {
    try {
      await lockClient.query("BEGIN");
      lockTransactionOpen = true;
      const locked = await tryAcquirePostgresTransactionLock(lockClient, "fpct-email-campaign", campaignId);
      if (!locked) {
        await lockClient.query("ROLLBACK");
        lockTransactionOpen = false;
        throw new CampaignDeliveryError("This campaign is already being processed. Try again when the current delivery finishes.", 409);
      }
    } catch (error) {
      if (!(error instanceof CampaignDeliveryError)) {
        lockClientDiscard = error instanceof Error ? error : new Error("Email campaign lock setup failed.");
      }
      throw error;
    }

    businessClient = await databasePool.connect();
    const client = businessClient;
    let recipients: Array<{ member_id: string; email: string }> = [];
    let title = "";
    let subject = "";
    let body = "";
    let moreRemaining = false;

    await client.query("BEGIN");
    try {
      const result = await client.query(
        "SELECT id,title,subject,body,status FROM app.email_campaigns WHERE id=$1 FOR UPDATE",
        [campaignId],
      );
      if (!result.rows[0]) throw new CampaignDeliveryError("Campaign not found.", 404);
      const campaign = result.rows[0];
      if (!["draft", "partial", "failed", "queued"].includes(campaign.status)) {
        throw new CampaignDeliveryError("Only draft or incomplete campaigns can be sent.", 409);
      }

      const eligible = await client.query(
        "SELECT m.id AS member_id,m.email FROM app.members m JOIN public.\"user\" u ON u.id=m.auth_user_id WHERE m.deleted_at IS NULL AND m.membership_status='active' AND m.email_communications_consent=true AND m.email_consent_at IS NOT NULL AND (m.email_delivery_suppressed_at IS NULL OR lower(m.email_delivery_suppressed_email) IS DISTINCT FROM lower(m.email)) AND m.email IS NOT NULL AND u.\"emailVerified\"=true AND lower(u.email)=lower(m.email) AND NOT EXISTS(SELECT 1 FROM app.email_campaign_recipients prior WHERE prior.campaign_id=$1 AND prior.member_id=m.id AND (prior.status='sent' OR (prior.status='sending' AND (prior.updated_at>now()-interval '15 minutes' OR ($2::boolean=false AND $3::boolean=false))) OR (prior.status='failed' AND prior.error_message LIKE 'DELIVERY_UNCERTAIN:%' AND $3::boolean=false) OR (prior.status='failed' AND prior.error_message LIKE 'SKIPPED:%'))) ORDER BY m.id LIMIT 101",
        [campaignId, idempotentProvider, options.retryUncertain === true],
      );
      if (!eligible.rowCount) {
        throw new CampaignDeliveryError("No eligible recipients. Members need active membership, a linked verified account and explicit email consent.", 422);
      }

      moreRemaining = eligible.rows.length > 100;
      const batch = eligible.rows.slice(0, 100);
      title = String(campaign.title);
      subject = String(campaign.subject);
      body = String(campaign.body);

      for (const recipient of batch) {
        await client.query(
          "INSERT INTO app.email_campaign_recipients(campaign_id,member_id,recipient_email,status,attempt_count,attempted_at,updated_at) VALUES($1,$2,$3,'sending',0,NULL,now()) ON CONFLICT(campaign_id,member_id) DO UPDATE SET recipient_email=EXCLUDED.recipient_email,status='sending',updated_at=now(),error_message=NULL WHERE app.email_campaign_recipients.status <> 'sent'",
          [campaignId, recipient.member_id, recipient.email],
        );
      }
      recipients = batch.map((item) => ({ member_id: item.member_id, email: item.email }));
      await client.query("UPDATE app.email_campaigns SET status='queued',updated_by=$2 WHERE id=$1", [campaignId, actorId]);
      await client.query("COMMIT");
      client.release();
      businessClient = undefined;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }

    let sentThisRun = 0;
    let failedThisRun = 0;
    let skippedThisRun = 0;
    for (const recipient of recipients) {
      const consent = await databasePool.query(
        "SELECT 1 FROM app.members m JOIN public.\"user\" u ON u.id=m.auth_user_id WHERE m.id=$1 AND lower(m.email)=lower($2) AND m.deleted_at IS NULL AND m.membership_status='active' AND m.email_communications_consent=true AND m.email_consent_at IS NOT NULL AND (m.email_delivery_suppressed_at IS NULL OR lower(m.email_delivery_suppressed_email) IS DISTINCT FROM lower(m.email)) AND u.\"emailVerified\"=true AND lower(u.email)=lower(m.email)",
        [recipient.member_id, recipient.email],
      );
      if (!consent.rowCount) {
        await databasePool.query(
          "UPDATE app.email_campaign_recipients SET status='failed',error_message='SKIPPED: consent, membership or verified email changed before delivery',updated_at=now() WHERE campaign_id=$1 AND member_id=$2",
          [campaignId, recipient.member_id],
        );
        skippedThisRun++;
        continue;
      }

      await databasePool.query(
        "UPDATE app.email_campaign_recipients SET attempt_count=attempt_count+1,attempted_at=now(),updated_at=now() WHERE campaign_id=$1 AND member_id=$2 AND status='sending'",
        [campaignId, recipient.member_id],
      );
      try {
        const unsubscribeUrl = createEmailUnsubscribeUrl(recipient.member_id, recipient.email);
        const result = await sender({
          to: recipient.email,
          subject,
          idempotencyKey: campaignId + ":" + recipient.member_id,
          headers: { "List-Unsubscribe": "<" + unsubscribeUrl + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
          html: "<main style=\"font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#263b30;line-height:1.7\"><p style=\"font-size:12px;letter-spacing:2px;color:#9a7b43\">FPCT ARARAT CITY CHURCH | SINGIDA</p><h1 style=\"font-family:Georgia,serif\">" + escapeEmailHtml(title) + "</h1><div style=\"white-space:pre-wrap\">" + escapeEmailHtml(body) + "</div><hr style=\"border:0;border-top:1px solid #ddd;margin-top:32px\"><p style=\"font-size:12px;color:#788277\">You receive church email updates because you opted in through your member profile. <a href=\"" + escapeEmailHtml(unsubscribeUrl) + "\">Unsubscribe</a>.</p></main>",
          text: title + "\n\n" + body + "\n\nFPCT Ararat City Church, Singida. You receive these updates because you opted in. Unsubscribe: " + unsubscribeUrl,
        });
        await databasePool.query(
          "UPDATE app.email_campaign_recipients SET status='sent',provider_message_id=$3,sent_at=now(),error_message=NULL,updated_at=now() WHERE campaign_id=$1 AND member_id=$2",
          [campaignId, recipient.member_id, result.id],
        );
        sentThisRun++;
      } catch (error) {
        await persistOperationalFailure({ event: "email_campaign_delivery_failed", operation: "recipient_attempt" });
        const message = error instanceof Error ? error.message.slice(0, 500) : "Provider error";
        const uncertain = sender === sendChurchEmail && isAmbiguousDeliveryFailure(error, idempotentProvider);
        const recordedError = uncertain
          ? "DELIVERY_UNCERTAIN: SMTP did not confirm whether it accepted this message. Check provider records before authorizing a retry."
          : message;
        await databasePool.query(
          "UPDATE app.email_campaign_recipients SET status='failed',error_message=$3,updated_at=now() WHERE campaign_id=$1 AND member_id=$2",
          [campaignId, recipient.member_id, recordedError],
        );
        failedThisRun++;
      }
    }

    businessClient = await databasePool.connect();
    const finalClient = businessClient;
    await finalClient.query("BEGIN");
    try {
      const counts = await finalClient.query(
        "SELECT count(*)::int AS recipients,count(*) FILTER(WHERE status='sent')::int AS sent,count(*) FILTER(WHERE status='failed' AND coalesce(error_message,'') NOT LIKE 'DELIVERY_UNCERTAIN:%' AND coalesce(error_message,'') NOT LIKE 'SKIPPED:%')::int AS failed,count(*) FILTER(WHERE status='failed' AND error_message LIKE 'DELIVERY_UNCERTAIN:%')::int AS uncertain,count(*) FILTER(WHERE status='failed' AND error_message LIKE 'SKIPPED:%')::int AS skipped,count(*) FILTER(WHERE status='sending')::int AS sending FROM app.email_campaign_recipients WHERE campaign_id=$1",
        [campaignId],
      );
      const totals = counts.rows[0];
      const finalStatus = Number(totals.uncertain) > 0 || moreRemaining || Number(totals.sending) > 0
        ? "partial"
        : Number(totals.failed) > 0
          ? Number(totals.sent) > 0 ? "partial" : "failed"
          : "sent";
      await finalClient.query(
        "UPDATE app.email_campaigns SET status=$2,sent_at=CASE WHEN $2='sent' AND $3>0 THEN coalesce(sent_at,now()) ELSE NULL END,recipient_count=$4,updated_by=$5 WHERE id=$1",
        [campaignId, finalStatus, totals.sent, totals.recipients, actorId],
      );
      await finalClient.query(
        "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'email_campaign.delivery_attempted','email_campaign',$2,$3::jsonb)",
        [actorId, campaignId, JSON.stringify({ sent: sentThisRun, failed: failedThisRun, skipped: skippedThisRun, uncertain: totals.uncertain, attempted: sentThisRun + failedThisRun, checked: recipients.length, totalSent: totals.sent, totalFailed: totals.failed, totalSkipped: totals.skipped, retryUncertain: options.retryUncertain === true, moreRemaining })],
      );
      await finalClient.query("COMMIT");
      lockWorkCompleted = true;
      return {
        sent: sentThisRun,
        failed: failedThisRun,
        skipped: skippedThisRun,
        uncertain: Number(totals.uncertain),
        attempted: sentThisRun + failedThisRun,
        checked: recipients.length,
        totalRecipients: Number(totals.recipients),
        totalSent: Number(totals.sent),
        totalFailed: Number(totals.failed),
        totalSkipped: Number(totals.skipped),
        moreRemaining,
        limit: 100,
        status: finalStatus,
      };
    } catch (error) {
      await finalClient.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  } finally {
    let cleanupError = lockClientDiscard;
    if (lockTransactionOpen) {
      try {
        await lockClient.query(lockWorkCompleted ? "COMMIT" : "ROLLBACK");
      } catch (error) {
        cleanupError = error instanceof Error ? error : new Error("Email campaign lock cleanup failed.");
      }
    }
    businessClient?.release();
    lockClient.release(cleanupError);
    if (cleanupError) throw cleanupError;
  }
}
