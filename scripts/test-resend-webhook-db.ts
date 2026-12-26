import { config } from "dotenv";
import { Pool } from "pg";
import assert from "node:assert/strict";
import { persistResendCampaignEvent } from "../src/lib/email/persist-resend-event";
import type { ResendCampaignEvent } from "../src/lib/email/resend-webhook";
config({ path: ".env.local" });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for the isolated local webhook DB test.");
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 5000 });
const A = "10000000-0000-4000-8000-000000000001", B = "10000000-0000-4000-8000-000000000002", C = "10000000-0000-4000-8000-000000000003";
const EA = "webhook-a@example.invalid", EB = "webhook-b@example.invalid", EC = "webhook-c@example.invalid";
const MA = "re_dbtest_a", MB = "re_dbtest_b", MC = "re_dbtest_c", at = "2026-12-24T10:00:00.000Z";
async function main() {
  const c = await pool.connect();
  try {
    const privilege = await c.query("SELECT has_database_privilege(current_user,current_database(),'TEMP') AS can_temp");
    assert.equal(privilege.rows[0].can_temp, true);
    await c.query(`
      CREATE TEMP TABLE members (id uuid PRIMARY KEY,email_communications_consent boolean NOT NULL DEFAULT false,email_consent_at timestamptz,email_consent_source text,email_delivery_suppressed_at timestamptz,email_delivery_suppressed_email text,email_delivery_suppression_reason text);
      CREATE TEMP TABLE email_campaign_recipients (member_id uuid NOT NULL,recipient_email text NOT NULL,provider_message_id text,delivered_at timestamptz,delivery_delayed_at timestamptz,bounced_at timestamptz,complained_at timestamptz,opened_at timestamptz,clicked_at timestamptz,failed_at timestamptz,suppressed_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now());
      CREATE TEMP TABLE email_campaign_events (provider_event_id text PRIMARY KEY,provider_message_id text NOT NULL,event_type text NOT NULL,occurred_at timestamptz NOT NULL,link_host text,matched_recipient_count integer NOT NULL);
      CREATE TEMP TABLE audit_log (actor_user_id text,action text NOT NULL,resource text NOT NULL,resource_id text,metadata jsonb NOT NULL DEFAULT '{}'::jsonb);
    `);
    await c.query("INSERT INTO pg_temp.members(id,email_communications_consent,email_consent_at,email_consent_source) VALUES ($1,true,$3,'member_portal'),($2,true,$3,'member_portal')", [A,B,at]);
    await c.query("INSERT INTO pg_temp.members(id,email_communications_consent,email_consent_at,email_consent_source) VALUES ($1,true,$2,'member_portal')", [C, at]);
    await c.query("INSERT INTO pg_temp.email_campaign_recipients(member_id,recipient_email,provider_message_id) VALUES ($1,$2,$3),($4,$5,$6),($7,$8,$9)", [A,EA,MA,B,EB,MB,C,EC,MC]);

    const delivered: ResendCampaignEvent = {type:"email.delivered",created_at:at,data:{email_id:MA,to:[EA]}};
    assert.deepEqual(await persistResendCampaignEvent(c,delivered,"evt-db-delivered","pg_temp"),{duplicate:false,matched:1});
    assert.ok((await c.query("SELECT delivered_at FROM pg_temp.email_campaign_recipients WHERE provider_message_id=$1",[MA])).rows[0].delivered_at);
    assert.equal((await persistResendCampaignEvent(c,delivered,"evt-db-delivered","pg_temp")).duplicate,true);
    assert.equal((await c.query("SELECT count(*)::int n FROM pg_temp.email_campaign_events WHERE provider_event_id='evt-db-delivered'")).rows[0].n,1);
    console.log("PASS: delivery persistence and duplicate-event idempotency");

    const mismatch: ResendCampaignEvent = {type:"email.opened",created_at:at,data:{email_id:MA,to:[EB]}};
    assert.equal((await persistResendCampaignEvent(c,mismatch,"evt-db-mismatch","pg_temp")).matched,0);
    assert.equal((await c.query("SELECT opened_at FROM pg_temp.email_campaign_recipients WHERE provider_message_id=$1",[MA])).rows[0].opened_at,null);
    console.log("PASS: recipient mismatch cannot mutate another recipient");

    const hard: ResendCampaignEvent = {type:"email.bounced",created_at:at,data:{email_id:MA,to:[EA],bounce:{type:"Permanent"}}};
    await persistResendCampaignEvent(c,hard,"evt-db-hard","pg_temp");
    const hardState=(await c.query("SELECT email_delivery_suppressed_email,email_delivery_suppression_reason,email_communications_consent FROM pg_temp.members WHERE id=$1",[A])).rows[0];
    assert.equal(hardState.email_delivery_suppressed_email,EA); assert.equal(hardState.email_delivery_suppression_reason,"hard_bounce"); assert.equal(hardState.email_communications_consent,true);
    assert.equal((await c.query("SELECT count(*)::int n FROM pg_temp.audit_log WHERE resource_id=$1",[A])).rows[0].n,1);
    console.log("PASS: permanent bounce suppresses matching address, preserves opt-in, audits change");

    const transient: ResendCampaignEvent = {type:"email.bounced",created_at:at,data:{email_id:MB,to:[EB],bounce:{type:"Transient"}}};
    await persistResendCampaignEvent(c,transient,"evt-db-transient","pg_temp");
    assert.equal((await c.query("SELECT email_delivery_suppression_reason FROM pg_temp.members WHERE id=$1",[B])).rows[0].email_delivery_suppression_reason,null);
    console.log("PASS: transient bounce does not suppress address");

    const complaint: ResendCampaignEvent = {type:"email.complained",created_at:at,data:{email_id:MB,to:[EB]}};
    await persistResendCampaignEvent(c,complaint,"evt-db-complaint","pg_temp");
    const consent=(await c.query("SELECT email_communications_consent,email_consent_at,email_consent_source FROM pg_temp.members WHERE id=$1",[B])).rows[0];
    assert.equal(consent.email_communications_consent,false); assert.equal(consent.email_consent_at,null); assert.equal(consent.email_consent_source,"resend_complaint");
    assert.equal((await c.query("SELECT count(*)::int n FROM pg_temp.audit_log WHERE action='member.email_consent_revoked_by_complaint' AND resource_id=$1",[B])).rows[0].n,1);
    console.log("PASS: complaint revokes consent and writes audit record");

    const prevComplaint: ResendCampaignEvent = {type:"email.suppressed",created_at:at,data:{email_id:MA,to:[EA],suppressed:{reason:"previous_complaint"}}};
    await persistResendCampaignEvent(c,prevComplaint,"evt-db-prev-complaint","pg_temp");
    assert.equal((await c.query("SELECT email_communications_consent FROM pg_temp.members WHERE id=$1",[A])).rows[0].email_communications_consent,false);
    console.log("PASS: previous-complaint suppression revokes consent");

    const prevBounce: ResendCampaignEvent = {type:"email.suppressed",created_at:at,data:{email_id:MB,to:[EB],suppressed:{reason:"previous_bounce"}}};
    await persistResendCampaignEvent(c,prevBounce,"evt-db-prev-bounce","pg_temp");
    const suppressed=(await c.query("SELECT email_delivery_suppressed_email,email_delivery_suppression_reason FROM pg_temp.members WHERE id=$1",[B])).rows[0];
    assert.equal(suppressed.email_delivery_suppressed_email,EB); assert.equal(suppressed.email_delivery_suppression_reason,"provider_suppression");
    console.log("PASS: previous-bounce provider suppression is persisted");

    await c.query("ALTER TABLE pg_temp.audit_log ADD CONSTRAINT reject_complaint_audit CHECK (NOT (action = 'member.email_consent_revoked_by_complaint' AND resource_id = '10000000-0000-4000-8000-000000000003'))");
    const rollbackComplaint: ResendCampaignEvent = {type:"email.complained",created_at:at,data:{email_id:MC,to:[EC]}};
    await assert.rejects(() => persistResendCampaignEvent(c,rollbackComplaint,"evt-db-rollback","pg_temp"));
    assert.equal((await c.query("SELECT email_communications_consent FROM pg_temp.members WHERE id=$1",[C])).rows[0].email_communications_consent,true);
    assert.equal((await c.query("SELECT count(*)::int n FROM pg_temp.email_campaign_events WHERE provider_event_id='evt-db-rollback'")).rows[0].n,0);
    console.log("PASS: failed audit write rolls back event insert and consent mutation atomically");

    await assert.rejects(() => persistResendCampaignEvent(c,delivered,"evt-db-invalid-schema","pg_temp;drop_schema"),/Invalid webhook persistence schema/);
    assert.equal((await c.query("SELECT count(*)::int n FROM pg_temp.email_campaign_events WHERE provider_event_id='evt-db-invalid-schema'")).rows[0].n,0);
    console.log("PASS: injected schema identifier is rejected");
    console.log("PASS: all webhook persistence tests used connection-local temporary tables only");
  } finally { c.release(); }
}
main().catch((e:unknown)=>{console.error(e);process.exitCode=1;}).finally(()=>pool.end());
