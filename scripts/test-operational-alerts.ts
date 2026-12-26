import assert from "node:assert/strict";
import { planOperationalAlert } from "../src/lib/observability/operational-alerts";
import type { OperationalEventRecord, OperationalFailure } from "../src/lib/observability/operational-events";

const timestamp = "2026-12-26T19:00:00.000Z";
function event(
  type: OperationalFailure["event"],
  operation: OperationalFailure["operation"],
  extra: Record<string, unknown> = {},
): OperationalEventRecord {
  return {
    schemaVersion: 1,
    timestamp,
    service: "fpct-ararat-city-church",
    severity: "error",
    event: type,
    operation,
    ...extra,
  } as OperationalEventRecord;
}

const cases = [
  { input: event("health_check_failed", "database"), route: "infrastructure", severity: "critical", title: "Church platform dependency unavailable" },
  { input: event("health_check_failed", "media_storage"), route: "infrastructure", severity: "critical", title: "Church platform dependency unavailable" },
  { input: event("scheduled_job_failed", "monthly_church_reports"), route: "scheduled-operations", severity: "error", title: "Scheduled church task failed" },
  { input: event("email_webhook_failed", "persist_event"), route: "communications", severity: "error", title: "Email event processing failed" },
  { input: event("email_campaign_delivery_failed", "recipient_attempt"), route: "communications", severity: "error", title: "Email campaign delivery failed" },
  { input: event("media_storage_failed", "delete"), route: "content-operations", severity: "error", title: "Media storage operation failed" },
] as const;

for (const item of cases) {
  const alert = planOperationalAlert(item.input);
  assert.equal(alert.route, item.route);
  assert.equal(alert.severity, item.severity);
  assert.equal(alert.title, item.title);
  assert.equal(alert.deduplicationWindowSeconds, 900);
  assert.equal(alert.occurredAt, timestamp);
  assert.equal(alert.service, "fpct-ararat-city-church");
  assert.equal(alert.deduplicationKey, `fpct-ararat-city-church:${item.input.event}:${item.input.operation}`);
}

const first = planOperationalAlert(cases[0].input);
const repeated = planOperationalAlert({ ...cases[0].input, timestamp: "2026-12-26T19:01:00.000Z" });
assert.equal(first.deduplicationKey, repeated.deduplicationKey, "repeated incidents must share a stable deduplication key");
assert.notEqual(first.occurredAt, repeated.occurredAt, "the latest occurrence timestamp must be retained");

const distinct = planOperationalAlert(event("health_check_failed", "media_storage"));
assert.notEqual(first.deduplicationKey, distinct.deduplicationKey, "different dependency failures must not collapse into one alert");

const polluted = planOperationalAlert(event("email_webhook_failed", "persist_event", {
  email: "member@example.invalid",
  memberId: "member-secret",
  providerError: "private provider response",
  token: "private-token",
}));
const serialized = JSON.stringify(polluted);
for (const forbidden of ["member@example.invalid", "member-secret", "private provider response", "private-token"]) {
  assert.equal(serialized.includes(forbidden), false, `alert contract leaked ${forbidden}`);
}

console.log("PASS all operational event families map to explicit severity and routing");
console.log("PASS repeated event/operation pairs share stable deduplication keys");
console.log("PASS distinct operations retain separate deduplication identities");
console.log("PASS alert payload contains only fixed safe fields and summaries");
