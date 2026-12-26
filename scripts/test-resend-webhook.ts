import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import {
  getResendClickHost,
  getResendEventOccurredAt,
  getResendEventRecipient,
  isPermanentResendBounce,
  isResendProviderSuppression,
  isResendComplaintSuppression,
  readBoundedRawBody,
  verifyResendWebhook,
} from "../src/lib/email/resend-webhook";

async function main() {
  const now = 1_800_000_000;
  const secret = "whsec_" + Buffer.from("fpct-webhook-test-secret-32-bytes").toString("base64");
  const eventId = "evt_test_01";
  const timestamp = String(now);
  const raw = JSON.stringify({
    type: "email.delivered",
    created_at: "2026-12-24T10:00:00.000Z",
    data: { email_id: "re_test_123", to: ["member@example.org"] },
  });
  const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(eventId + "." + timestamp + "." + raw)
    .digest("base64");
  const headers = new Headers({
    "svix-id": eventId,
    "svix-timestamp": timestamp,
    "svix-signature": "v1," + signature,
  });

  const event = verifyResendWebhook(raw, headers, secret, now);
  assert.equal(event.type, "email.delivered");
  assert.equal(isPermanentResendBounce(event), false);
  const hardBounce = verifyResendWebhook(JSON.stringify({ type: "email.bounced", created_at: "2026-12-24T10:01:00.000Z", data: { email_id: "re_bounce", to: ["member@example.org"], bounce: { type: "Permanent", subType: "NoEmail", message: "Address does not exist" } } }), new Headers({ "svix-id": eventId, "svix-timestamp": timestamp, "svix-signature": "v1," + createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(eventId + "." + timestamp + "." + JSON.stringify({ type: "email.bounced", created_at: "2026-12-24T10:01:00.000Z", data: { email_id: "re_bounce", to: ["member@example.org"], bounce: { type: "Permanent", subType: "NoEmail", message: "Address does not exist" } } })).digest("base64") }), secret, now);
  assert.equal(isPermanentResendBounce(hardBounce), true);
  const providerSuppression = { type: "email.suppressed", data: { email_id: "re_suppressed", suppressed: { reason: "previous_bounce" } } } as const;
  assert.equal(isResendProviderSuppression(providerSuppression), true);
  assert.equal(isResendComplaintSuppression({ type: "email.suppressed", data: { email_id: "re_complaint", suppressed: { reason: "previous_complaint" } } }), true);
  const persistence = readFileSync("src/lib/email/persist-resend-event.ts", "utf8");
  assert.ok(persistence.includes("app.persist_resend_campaign_event($1,$2,$3,$4,$5,$6,$7,$8)"));
  assert.ok(persistence.includes("isResendComplaintSuppression(event)"));
  assert.ok(persistence.includes("isPermanentResendBounce(event)"));
  const webhookRoute = readFileSync("src/app/api/webhooks/resend/route.ts", "utf8");
  assert.ok(webhookRoute.includes("getEmailWebhookDatabasePool"));
  assert.ok(!webhookRoute.includes("databasePool"));
  const leastPrivilege = readFileSync("database/migrations/0046_email_webhook_least_privilege.sql", "utf8");
  assert.ok(leastPrivilege.includes("SECURITY DEFINER"));
  assert.ok(leastPrivilege.includes("GRANT EXECUTE ON FUNCTION"));
  assert.ok(readFileSync("scripts/provision-local-email-webhook-role.ts", "utf8").includes("NOLOGIN"));
  assert.ok(leastPrivilege.includes("SET search_path = pg_catalog, app"));
  const migration = readFileSync("database/migrations/0045_email_campaign_tracking.sql", "utf8");
  assert.ok(migration.includes("email_delivery_suppressed_email text"));
  assert.ok(migration.includes("UPDATE (email_delivery_suppressed_at, email_delivery_suppressed_email"));
  assert.equal(event.data.email_id, "re_test_123");
  assert.equal(getResendEventRecipient(event.data.to), "member@example.org");
  assert.equal(getResendEventOccurredAt(event), "2026-12-24T10:00:00.000Z");
  assert.equal(getResendEventOccurredAt({ type: 'email.opened', created_at: '2026-12-24T11:00:00.000Z', data: { email_id: 're_time', created_at: '2026-12-24T10:00:00.000Z' } }), '2026-12-24T11:00:00.000Z', 'provider event timestamp takes precedence over message timestamp');
  assert.equal(getResendClickHost({
    type: "email.clicked",
    data: { email_id: "re_click", click: { link: "https://fpct.example.org/events?secret=do-not-store" } },
  }), "fpct.example.org");
  assert.equal(getResendClickHost({
    type: "email.clicked",
    data: { email_id: "re_click", click: { link: "javascript:alert(1)" } },
  }), null);

  assert.throws(() => verifyResendWebhook(raw, new Headers(), secret, now), /signature headers/);
  assert.throws(() => verifyResendWebhook(raw, headers, secret, now + 600), /outside the allowed window/);
  assert.throws(() => verifyResendWebhook(raw, new Headers({
    "svix-id": eventId, "svix-timestamp": timestamp, "svix-signature": "v1,bad",
  }), secret, now), /Invalid webhook signature/);
  assert.throws(() => verifyResendWebhook(raw, headers, undefined, now), /not configured/);

  const signEvent = (body: string) => new Headers({ "svix-id": eventId, "svix-timestamp": timestamp, "svix-signature": "v1," + createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(eventId + "." + timestamp + "." + body).digest("base64") });
  const noRecipient = JSON.stringify({ type: "email.delivered", data: { email_id: "re_no_to" } });
  assert.throws(() => verifyResendWebhook(noRecipient, signEvent(noRecipient), secret, now), /single event recipient/);
  const multipleRecipients = JSON.stringify({ type: "email.delivered", data: { email_id: "re_multi_to", to: ["one@example.org", "two@example.org"] } });
  assert.throws(() => verifyResendWebhook(multipleRecipients, signEvent(multipleRecipients), secret, now), /single event recipient/);
  const missingBounceType = JSON.stringify({ type: "email.bounced", data: { email_id: "re_no_bounce_type", to: ["member@example.org"], bounce: { message: "permanent" } } });
  assert.throws(() => verifyResendWebhook(missingBounceType, signEvent(missingBounceType), secret, now), /Invalid bounce type/);
  const missingSuppressionReason = JSON.stringify({ type: "email.suppressed", data: { email_id: "re_no_suppression_reason", to: ["member@example.org"], suppressed: {} } });
  assert.throws(() => verifyResendWebhook(missingSuppressionReason, signEvent(missingSuppressionReason), secret, now), /Invalid suppression reason/);

  const unknownRaw = JSON.stringify({ type: "email.unknown", data: { email_id: "re_test_123" } });
  const unknownSignature = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(eventId + "." + timestamp + "." + unknownRaw).digest("base64");
  assert.throws(() => verifyResendWebhook(unknownRaw, new Headers({
    "svix-id": eventId, "svix-timestamp": timestamp, "svix-signature": "v1," + unknownSignature,
  }), secret, now), /Unsupported webhook event/);

  const oversized = new Request("https://example.test/webhook", {
    method: "POST",
    headers: { "content-length": "300000" },
    body: "x",
  });
  assert.deepEqual(await readBoundedRawBody(oversized), { ok: false, status: 413 });

  const malformed = new Request("https://example.test/webhook", {
    method: "POST",
    body: new Uint8Array([0xff, 0xfe]),
  });
  assert.deepEqual(await readBoundedRawBody(malformed), { ok: false, status: 400 });

  console.log("PASS: Resend webhook signature, replay window, event schema, recipient parsing, safe link metadata and body-limit tests.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
