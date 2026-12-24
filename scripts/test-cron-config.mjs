import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync("vercel.json", "utf8"));
const expected = {
  "monthly-church-reports": ["/api/cron/monthly-reports", "0 5 1 * *", "monthly_church_reports"],
  "analytics-retention-daily": ["/api/cron/analytics-retention", "15 5 * * *", "analytics_retention_daily"],
  "visitor-follow-up-daily": ["/api/cron/visitor-follow-ups", "0 5 * * *", "visitor_follow_up_daily"],
  "event-waitlist-hourly": ["/api/cron/event-waitlist", "0 * * * *", "event_waitlist_hourly"],
};
const runTracking = readFileSync("src/modules/website/infrastructure/automation-runs.ts", "utf8");
const localGrant = readFileSync("database/migrations/0044_automation_runs_runtime_grant.sql", "utf8");
const stagingGrant = readFileSync("database/staging-migrations/20261224_fpct_staging_cron_runtime_grants.sql", "utf8");
const migrationRunner = readFileSync("scripts/migrate-church.ts", "utf8");

assert.ok(config.schedules && typeof config.schedules === "object");
assert.deepEqual(Object.keys(config.schedules).sort(), Object.keys(expected).sort());
assert.match(runTracking, /if \(!id\) throw/);
assert.match(runTracking, /if \(update.rowCount !== 1\) throw/);
assert.match(localGrant, /automation_runs TO fpct_local_app/);
assert.match(localGrant, /automation_runs TO fpct_staging_runtime/);
assert.match(stagingGrant, /automation_runs TO fpct_staging_runtime/);
assert.match(migrationRunner, /automation_runs TO fpct_local_app/);

for (const [name, [path, expression, jobKey]] of Object.entries(expected)) {
  const schedule = config.schedules[name];
  assert.equal(schedule.path, path);
  assert.equal(schedule.schedule, expression);
  assert.equal(schedule.requestMethod, "GET");
  assert.equal(expression.trim().split(/\s+/).length, 5);
  const route = readFileSync(`src/app${path}/route.ts`, "utf8");
  assert.match(route, /export async function GET/);
  assert.match(route, /isAuthorizedCronRequest/);
  assert.ok(route.includes(`withCronLock("${jobKey}"`) || route.includes(`withCronLock('${jobKey}'`));
  const authGuardIndex = Math.max(
    route.indexOf("if (!isAuthorizedCronRequest(request))"),
    route.indexOf("if(!isAuthorizedCronRequest(request))"),
  );
  const lockCallIndex = route.indexOf("return withCronLock(");
  assert.ok(authGuardIndex >= 0 && lockCallIndex > authGuardIndex, `${name} must authenticate before acquiring its lock`);
  assert.match(route, /beginAutomationRun/);
  assert.match(route, /finishAutomationRun/);
}
console.log("PASS four Vercel Schedules map to authenticated GET routes with distinct locks, grants and mandatory run tracking");
