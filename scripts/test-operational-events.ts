import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recordOperationalFailure } from "../src/lib/observability/operational-events";

const originalError = console.error;
const messages: string[] = [];
console.error = (...args: unknown[]) => messages.push(args.map(String).join(" "));

try {
  const record = recordOperationalFailure({
    event: "scheduled_job_failed",
    operation: "monthly_church_reports",
  });

  assert.equal(record.schemaVersion, 1);
  assert.equal(record.service, "fpct-ararat-city-church");
  assert.equal(record.severity, "error");
  assert.equal(record.event, "scheduled_job_failed");
  assert.equal(record.operation, "monthly_church_reports");
  assert.ok(Number.isFinite(Date.parse(record.timestamp)));

  const emitted = JSON.parse(messages[0] ?? "null") as Record<string, unknown>;
  assert.deepEqual(Object.keys(emitted).sort(), [
    "event", "operation", "schemaVersion", "service", "severity", "timestamp",
  ]);
  assert.equal(emitted.operation, "monthly_church_reports");

  messages.length = 0;
  recordOperationalFailure({
    event: "email_webhook_failed",
    operation: "database_connect",
  });
  const webhookEvent = JSON.parse(messages[0] ?? "null") as Record<string, unknown>;
  assert.equal(webhookEvent.event, "email_webhook_failed");
  assert.equal(webhookEvent.operation, "database_connect");

  messages.length = 0;
  recordOperationalFailure({
    event: "email_webhook_failed",
    operation: "persist_event",
    error: new Error("secret@example.com token=super-secret raw-body=member-prayer"),
    request: { headers: { authorization: "Bearer secret-token" } },
  } as never);
  const redactionProbe = messages[0] ?? "";
  for (const forbidden of ["secret@example.com", "super-secret", "member-prayer", "secret-token", "raw-body"]) {
    assert.equal(redactionProbe.includes(forbidden), false, `Operational log leaked ${forbidden}`);
  }
  assert.deepEqual(Object.keys(JSON.parse(redactionProbe)).sort(), [
    "event", "operation", "schemaVersion", "service", "severity", "timestamp",
  ]);

  messages.length = 0;
  recordOperationalFailure({ event: "email_campaign_delivery_failed", operation: "recipient_attempt" });
  const campaignEvent = JSON.parse(messages[0] ?? "null") as Record<string, unknown>;
  assert.equal(campaignEvent.event, "email_campaign_delivery_failed");
  assert.equal(campaignEvent.operation, "recipient_attempt");

  messages.length = 0;
  recordOperationalFailure({ event: "media_storage_failed", operation: "quarantine" });
  const mediaEvent = JSON.parse(messages[0] ?? "null") as Record<string, unknown>;
  assert.equal(mediaEvent.event, "media_storage_failed");
  assert.equal(mediaEvent.operation, "quarantine");

  messages.length = 0;
  recordOperationalFailure({ event: "health_check_failed", operation: "database" });
  const healthEvent = JSON.parse(messages[0] ?? "null") as Record<string, unknown>;
  assert.equal(healthEvent.event, "health_check_failed");
  assert.equal(healthEvent.operation, "database");

  const campaignSource = readFileSync("src/modules/communication/application/deliver-email-campaign.ts", "utf8");
  const campaignRoute = readFileSync("src/app/api/email-campaigns/[id]/send/route.ts", "utf8");
  const mediaStorage = readFileSync("src/modules/media/infrastructure/storage.ts", "utf8");
  const mediaDeletion = readFileSync("src/modules/media/application/delete-media-file.ts", "utf8");
  const healthRoute = readFileSync("src/app/api/health/route.ts", "utf8");
  const mediaHealth = readFileSync("src/modules/media/infrastructure/storage.ts", "utf8");
  assert.match(campaignSource, /event: "email_campaign_delivery_failed", operation: "recipient_attempt"/);
  assert.match(campaignRoute, /event: "email_campaign_delivery_failed", operation: "campaign_execution"/);
  assert.match(mediaStorage, /event: "media_storage_failed"/);
  assert.match(mediaDeletion, /event: "media_storage_failed"/);
  assert.match(healthRoute, /checkMediaStorageHealth/);
  assert.match(healthRoute, /persistOperationalFailure/, "health-route dependency failures must persist durable incident state");
  const healthCheck = readFileSync("src/lib/observability/health-check.ts", "utf8");
  assert.match(healthCheck, /event: "health_check_failed", operation: "database"/);
  assert.match(healthCheck, /event: "health_check_failed", operation: "media_storage"/);
  assert.match(mediaHealth, /export async function checkMediaStorageHealth/);
  assert.match(mediaHealth, /storage\.listBuckets\(\)/);
  assert.match(mediaHealth, /names\.has\(PUBLIC_BUCKET\)/);
  assert.match(mediaHealth, /names\.has\(PRIVATE_BUCKET\)/);
  assert.match(mediaHealth, /constants\.R_OK \| constants\.W_OK \| constants\.X_OK/);

  console.log("PASS allowlisted scheduled-job, webhook, campaign and media operational events");
  console.log("PASS campaign delivery and media storage failure paths emit operational events");
  console.log("PASS structured JSON schema and timestamp");
  console.log("PASS unexpected Error/request fields are not serialized");
} finally {
  console.error = originalError;
}
