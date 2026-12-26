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

const eventColumns: Record<string, string> = {
  "email.delivered": "delivered_at",
  "email.delivery_delayed": "delivery_delayed_at",
  "email.bounced": "bounced_at",
  "email.complained": "complained_at",
  "email.opened": "opened_at",
  "email.clicked": "clicked_at",
  "email.failed": "failed_at",
  "email.suppressed": "suppressed_at",
};

export async function persistResendCampaignEvent(
  client: PoolClient,
  event: ResendCampaignEvent,
  eventId: string,
  schema = "app",
): Promise<{ duplicate: boolean; matched: number }> {
  // Schema injection is restricted to simple PostgreSQL identifiers. Production uses app;
  // isolated integration tests use the connection-local pg_temp schema.
  if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) throw new Error("Invalid webhook persistence schema.");
  const table = (name: string) => `"${schema}"."${name}"`;
  const occurredAt = getResendEventOccurredAt(event);
  const messageId = event.data.email_id;
  const recipientEmail = getResendEventRecipient(event.data.to);
  const clickHost = getResendClickHost(event);
  const column = eventColumns[event.type];

  await client.query("BEGIN");
  try {
    const matches = await client.query<{ member_id: string }>(
      `SELECT member_id FROM ${table("email_campaign_recipients")}
       WHERE provider_message_id = $1 AND ($2::text IS NULL OR lower(recipient_email) = lower($2)) FOR UPDATE`,
      [messageId, recipientEmail],
    );
    const inserted = await client.query(
      `INSERT INTO ${table("email_campaign_events")}
        (provider_event_id, provider_message_id, event_type, occurred_at, link_host, matched_recipient_count)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (provider_event_id) DO NOTHING`,
      [eventId, messageId, event.type, occurredAt, clickHost, matches.rowCount ?? 0],
    );
    if (!inserted.rowCount) {
      await client.query("COMMIT");
      return { duplicate: true, matched: matches.rowCount ?? 0 };
    }

    if (column && matches.rowCount) {
      const recipientClause = recipientEmail ? " AND lower(recipient_email) = lower($3)" : "";
      const values: unknown[] = [messageId, occurredAt];
      if (recipientEmail) values.push(recipientEmail);
      await client.query(
        `UPDATE ${table("email_campaign_recipients")}
         SET ${column} = coalesce(${column}, $2::timestamptz), updated_at = now()
         WHERE provider_message_id = $1${recipientClause}`,
        values,
      );
    }

    if ((isPermanentResendBounce(event) || isResendProviderSuppression(event)) && matches.rowCount && recipientEmail) {
      const reason = isPermanentResendBounce(event) ? "hard_bounce" : "provider_suppression";
      await client.query(
        `UPDATE ${table("members")}
         SET email_delivery_suppressed_at = $2::timestamptz,
             email_delivery_suppressed_email = $4,
             email_delivery_suppression_reason = $3
         WHERE id = ANY($1::uuid[])`,
        [matches.rows.map((match) => match.member_id), occurredAt, reason, recipientEmail],
      );
      await client.query(
        `UPDATE ${table("email_campaign_recipients")}
         SET suppressed_at = coalesce(suppressed_at, $2::timestamptz), updated_at = now()
         WHERE provider_message_id = $1 AND lower(recipient_email) = lower($3)`,
        [messageId, occurredAt, recipientEmail],
      );
      for (const match of matches.rows) {
        await client.query(
          `INSERT INTO ${table("audit_log")}(actor_user_id, action, resource, resource_id, metadata)
           VALUES (NULL, 'member.email_delivery_suppressed', 'member', $1, $2::jsonb)`,
          [match.member_id, JSON.stringify({ provider: "resend", reason, providerMessageId: messageId, providerEventId: eventId })],
        );
      }
    }

    if ((event.type === "email.complained" || isResendComplaintSuppression(event)) && matches.rowCount) {
      for (const match of matches.rows) {
        const revoked = await client.query(
          `UPDATE ${table("members")}
           SET email_communications_consent = false, email_consent_at = NULL, email_consent_source = 'resend_complaint'
           WHERE id = $1 AND email_communications_consent = true RETURNING id`,
          [match.member_id],
        );
        if (revoked.rowCount) {
          await client.query(
            `INSERT INTO ${table("audit_log")}(actor_user_id, action, resource, resource_id, metadata)
             VALUES (NULL, 'member.email_consent_revoked_by_complaint', 'member', $1, $2::jsonb)`,
            [match.member_id, JSON.stringify({ provider: "resend", providerMessageId: messageId, providerEventId: eventId })],
          );
        }
      }
    }
    await client.query("COMMIT");
    return { duplicate: false, matched: matches.rowCount ?? 0 };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      throw new WebhookRollbackError(error, rollbackError);
    }
    throw error;
  }
}

export class WebhookRollbackError extends Error {
  readonly discardConnection = true;
  constructor(readonly cause: unknown, readonly rollbackCause: unknown) {
    super("Resend webhook transaction rollback failed.");
  }
}
