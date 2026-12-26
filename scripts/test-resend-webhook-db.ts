import { config } from "dotenv";
import { Pool } from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { persistResendCampaignEvent } from "../src/lib/email/persist-resend-event";
import type { ResendCampaignEvent } from "../src/lib/email/resend-webhook";

config({ path: ".env.local" });
if (!process.env.DATABASE_MIGRATION_URL || !process.env.EMAIL_WEBHOOK_DATABASE_URL) {
  throw new Error("Local migration and dedicated webhook database URLs are required.");
}
const migrationTarget = new URL(process.env.DATABASE_MIGRATION_URL);
const webhookTarget = new URL(process.env.EMAIL_WEBHOOK_DATABASE_URL);
for (const target of [migrationTarget, webhookTarget]) {
  if (!["127.0.0.1", "::1", "localhost"].includes(target.hostname)
    || target.pathname !== "/fpct_ararat_city_church_local") {
    throw new Error("Refusing to run webhook role tests outside the local FPCT database.");
  }
}
const adminPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const webhookPool = new Pool({ connectionString: process.env.EMAIL_WEBHOOK_DATABASE_URL, max: 1 });
const memberA = randomUUID(), memberB = randomUUID(), memberC = randomUUID(), campaignId = randomUUID();
const suffix = randomUUID().replace(/-/g, "");
const emailA = `webhook-a-${suffix}@example.invalid`, emailB = `webhook-b-${suffix}@example.invalid`, emailC = `webhook-c-${suffix}@example.invalid`;
const messageA = `re-webhook-a-${suffix}`, messageB = `re-webhook-b-${suffix}`, messageC = `re-webhook-c-${suffix}`;
const eventIds: string[] = [];
const occurredAt = "2026-12-26T10:00:00.000Z";

function event(type: string, messageId: string, recipient: string, extra: Record<string, unknown> = {}): ResendCampaignEvent {
  return { type, created_at: occurredAt, data: { email_id: messageId, to: [recipient], ...extra } };
}
function newEventId() {
  const id = `evt-local-${randomUUID()}`;
  eventIds.push(id);
  return id;
}

async function main() {
  const admin = await adminPool.connect();
  const webhook = await webhookPool.connect();
  let fixtureCreated = false;
  try {
    const identity = await webhook.query(
      "SELECT current_user AS role, pg_has_role(current_user,'fpct_email_webhook','USAGE') AS has_webhook_group",
    );
    assert.equal(identity.rows[0].role, "fpct_email_webhook_login");
    assert.equal(identity.rows[0].has_webhook_group, true);

    const role = await webhook.query(
      "SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname=current_user",
    );
    assert.deepEqual(role.rows[0], { rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolbypassrls: false });

    const access = await webhook.query(`
      SELECT
        has_table_privilege(current_user,'app.email_campaign_events','INSERT') AS event_insert,
        has_table_privilege(current_user,'app.email_campaign_events','SELECT') AS event_select,
        has_table_privilege(current_user,'app.email_campaign_recipients','SELECT') AS recipient_select,
        has_table_privilege(current_user,'app.email_campaign_recipients','UPDATE') AS recipient_update,
        has_table_privilege(current_user,'app.members','SELECT') AS member_select,
        has_table_privilege(current_user,'app.members','UPDATE') AS member_update,
        has_table_privilege(current_user,'app.audit_log','INSERT') AS audit_insert,
        has_function_privilege(current_user,'app.persist_resend_campaign_event(text,text,text,timestamp with time zone,text,text,text,boolean)','EXECUTE') AS function_execute
    `);
    assert.deepEqual(access.rows[0], {
      event_insert: false, event_select: false, recipient_select: false, recipient_update: false,
      member_select: false, member_update: false, audit_insert: false, function_execute: true,
    });
    console.log("PASS: dedicated login has EXECUTE only and no direct campaign/member/audit table privileges.");

    await admin.query("BEGIN");
    try {
      await admin.query(
        "INSERT INTO app.members (id,member_number,first_name,last_name,email,email_communications_consent,email_consent_at,email_consent_source) VALUES ($1,$4,'Webhook','Test',$5,true,$7,'member_portal'),($2,$4||'-b','Webhook','Test B',$6,true,$7,'member_portal'),($3,$4||'-c','Webhook','Test C',$8,true,$7,'member_portal')",
        [memberA, memberB, memberC, `WEBHOOK-${suffix}`, emailA, emailB, occurredAt, emailC],
      );
      await admin.query(
        "INSERT INTO app.email_campaigns (id,title,subject,body) VALUES ($1,'Webhook role fixture','Webhook test','Synthetic local database fixture only.')",
        [campaignId],
      );
      await admin.query(
        "INSERT INTO app.email_campaign_recipients (campaign_id,member_id,recipient_email,status,provider_message_id) VALUES ($1,$2,$3,'sent',$4),($1,$5,$6,'sent',$7),($1,$8,$9,'sent',$10)",
        [campaignId, memberA, emailA, messageA, memberB, emailB, messageB, memberC, emailC, messageC],
      );
      await admin.query("COMMIT");
      fixtureCreated = true;
    } catch (error) {
      await admin.query("ROLLBACK");
      throw error;
    }

    const delivered = event("email.delivered", messageA, emailA);
    const deliveredId = newEventId();
    assert.deepEqual(await persistResendCampaignEvent(webhook, delivered, deliveredId), { duplicate: false, matched: 1 });
    assert.equal((await admin.query("SELECT delivered_at IS NOT NULL AS updated FROM app.email_campaign_recipients WHERE provider_message_id=$1", [messageA])).rows[0].updated, true);
    assert.equal((await persistResendCampaignEvent(webhook, delivered, deliveredId)).duplicate, true);
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM app.email_campaign_events WHERE provider_event_id=$1", [deliveredId])).rows[0].n, 1);
    console.log("PASS: delivered event persisted and duplicate event ID is idempotent.");

    const mismatchId = newEventId();
    const mismatch = event("email.opened", messageA, emailB);
    assert.deepEqual(await persistResendCampaignEvent(webhook, mismatch, mismatchId), { duplicate: false, matched: 0 });
    assert.equal((await admin.query("SELECT opened_at FROM app.email_campaign_recipients WHERE provider_message_id=$1", [messageA])).rows[0].opened_at, null);
    console.log("PASS: mismatched recipient cannot mutate another campaign recipient.");

    const hardBounceId = newEventId();
    await persistResendCampaignEvent(webhook, event("email.bounced", messageA, emailA, { bounce: { type: "Permanent" } }), hardBounceId);
    const hard = (await admin.query("SELECT email_delivery_suppressed_email,email_delivery_suppression_reason,email_communications_consent FROM app.members WHERE id=$1", [memberA])).rows[0];
    assert.deepEqual(hard, { email_delivery_suppressed_email: emailA, email_delivery_suppression_reason: "hard_bounce", email_communications_consent: true });
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM app.audit_log WHERE resource_id=$1 AND action='member.email_delivery_suppressed'", [memberA])).rows[0].n, 1);
    console.log("PASS: permanent bounce suppresses only the matched address, preserves consent, and audits.");

    await persistResendCampaignEvent(webhook, event("email.bounced", messageB, emailB, { bounce: { type: "Transient" } }), newEventId());
    assert.equal((await admin.query("SELECT email_delivery_suppression_reason FROM app.members WHERE id=$1", [memberB])).rows[0].email_delivery_suppression_reason, null);
    console.log("PASS: transient bounce does not suppress the member.");

    await persistResendCampaignEvent(webhook, event("email.complained", messageB, emailB), newEventId());
    const consent = (await admin.query("SELECT email_communications_consent,email_consent_at,email_consent_source FROM app.members WHERE id=$1", [memberB])).rows[0];
    assert.deepEqual(consent, { email_communications_consent: false, email_consent_at: null, email_consent_source: "resend_complaint" });
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM app.audit_log WHERE resource_id=$1 AND action='member.email_consent_revoked_by_complaint'", [memberB])).rows[0].n, 1);
    console.log("PASS: complaint revokes consent and writes audit record.");

    await persistResendCampaignEvent(webhook, event("email.suppressed", messageA, emailA, { suppressed: { reason: "previous_complaint" } }), newEventId());
    assert.equal((await admin.query("SELECT email_communications_consent FROM app.members WHERE id=$1", [memberA])).rows[0].email_communications_consent, false);
    await persistResendCampaignEvent(webhook, event("email.suppressed", messageB, emailB, { suppressed: { reason: "previous_bounce" } }), newEventId());
    assert.deepEqual((await admin.query("SELECT email_delivery_suppressed_email,email_delivery_suppression_reason FROM app.members WHERE id=$1", [memberB])).rows[0], {
      email_delivery_suppressed_email: emailB, email_delivery_suppression_reason: "provider_suppression",
    });
    console.log("PASS: previous complaint revokes consent; previous bounce suppression is address-scoped.");

    const rollbackId = newEventId();
    await webhook.query("BEGIN");
    await persistResendCampaignEvent(webhook, event("email.opened", messageC, emailC), rollbackId);
    await webhook.query("ROLLBACK");
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM app.email_campaign_events WHERE provider_event_id=$1", [rollbackId])).rows[0].n, 0);
    assert.equal((await admin.query("SELECT opened_at FROM app.email_campaign_recipients WHERE provider_message_id=$1", [messageC])).rows[0].opened_at, null);
    console.log("PASS: caller transaction rollback removes event and tracking update atomically.");

    await assert.rejects(() => webhook.query("SELECT * FROM app.email_campaign_recipients"), (error: { code?: string }) => error.code === "42501");
    await assert.rejects(() => webhook.query("UPDATE app.members SET email='forbidden@example.invalid' WHERE id=$1", [memberA]), (error: { code?: string }) => error.code === "42501");
    await assert.rejects(() => webhook.query("INSERT INTO app.email_campaign_events(provider_event_id,provider_message_id,event_type,occurred_at) VALUES('direct-forbidden','x','email.sent',now())"), (error: { code?: string }) => error.code === "42501");
    console.log("PASS: direct table SELECT/UPDATE/INSERT attempts are denied.");

  } finally {
    try {
      if (fixtureCreated) {
        await admin.query("DELETE FROM app.audit_log WHERE resource_id = ANY($1::text[])", [[memberA, memberB, memberC]]);
        await admin.query("DELETE FROM app.email_campaign_events WHERE provider_event_id = ANY($1::text[])", [eventIds]);
        await admin.query("DELETE FROM app.email_campaign_recipients WHERE campaign_id=$1", [campaignId]);
        await admin.query("DELETE FROM app.email_campaigns WHERE id=$1", [campaignId]);
        await admin.query("DELETE FROM app.members WHERE id = ANY($1::uuid[])", [[memberA, memberB, memberC]]);
      }
    } finally {
      webhook.release();
      admin.release();
    }
  }
}
main().catch((error: unknown) => { console.error(error); process.exitCode = 1; })
  .finally(async () => { await Promise.all([adminPool.end(), webhookPool.end()]); });
