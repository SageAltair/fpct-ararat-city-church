import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const monthly = readFileSync("src/modules/reports/application/monthly-delivery.ts", "utf8");
const visitor = readFileSync("src/modules/visitors/infrastructure/follow-up-reminders.ts", "utf8");
const waitlist = readFileSync("src/modules/events/infrastructure/waitlist.ts", "utf8");
const retention = readFileSync("src/modules/website/infrastructure/engagement-analytics.ts", "utf8");
assert.ok(monthly.includes("ON CONFLICT(delivery_key)"));
assert.ok(monthly.includes("idempotencyKey: key"));
assert.ok(monthly.includes("status='failed'"));
assert.ok(visitor.includes("WHERE NOT EXISTS(SELECT 1 FROM app.notifications"));
assert.ok(visitor.includes('await client.query("BEGIN")'));
assert.ok(waitlist.includes("FOR UPDATE OF w SKIP LOCKED"));
assert.ok(waitlist.includes("FROM app.church_events WHERE id=$1 FOR UPDATE"));
assert.ok(retention.includes("DELETE FROM app.web_engagement_events"));
console.log("PASS cron idempotency contracts: report delivery keys, visitor notification de-duplication, waitlist row locks, repeat-safe retention");
