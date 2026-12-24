import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { getCronAuthorizationFailure, isAuthorizedCronRequest } from "../src/lib/cron-auth";

const secret = "a".repeat(64);
const request = (authorization: string) =>
  new Request("https://portal.example.test/api/cron/test", {
    headers: authorization ? { authorization } : {},
  });

assert.equal(isAuthorizedCronRequest(request(`Bearer ${secret}`), secret), true);
assert.equal(isAuthorizedCronRequest(request(`bearer ${secret}`), secret), true);
assert.equal(getCronAuthorizationFailure(request(""), secret), "unauthorized");
assert.equal(getCronAuthorizationFailure(request(secret), secret), "unauthorized");
assert.equal(getCronAuthorizationFailure(request(`Basic ${secret}`), secret), "unauthorized");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${"b".repeat(64)}`), secret), "unauthorized");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${secret} extra`), secret), "unauthorized");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${secret}`), "short"), "misconfigured");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${secret}`), "a".repeat(31)), "misconfigured");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${secret}`), "a".repeat(32) + " "), "misconfigured");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${secret}`), ""), "misconfigured");
assert.equal(getCronAuthorizationFailure(request(`Bearer ${"\u00e9".repeat(16)}`), "\u00e9".repeat(16)), null, "minimum length is measured in UTF-8 bytes");

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
  schedules?: Record<string, { path: string; schedule: string; requestMethod?: string; timezone?: string; jitter?: number }>;
  crons?: unknown;
};
assert.ok(config.schedules && typeof config.schedules === "object", "Vercel Schedules must use the schedules object");
assert.equal(config.crons, undefined, "legacy crons must not duplicate Schedules");

const expectedSchedules: Record<string, string> = {
  "monthly-church-reports": "0 8 1 * *",
  "analytics-retention-daily": "15 8 * * *",
  "visitor-follow-up-daily": "0 8 * * *",
  "event-waitlist-hourly": "0 * * * *",
};
assert.deepEqual(Object.keys(config.schedules).sort(), Object.keys(expectedSchedules).sort(), "all four named schedules must be present");

for (const [name, schedule] of Object.entries(config.schedules)) {
  assert.ok(schedule.path.startsWith("/api/cron/"), `${name} must target a cron route`);
  assert.equal(schedule.requestMethod, "GET", `${name} must use GET`);
  assert.equal(schedule.schedule, expectedSchedules[name], `${name} schedule must preserve its intended cadence`);
  assert.equal(schedule.timezone, "Africa/Dar_es_Salaam", `${name} must use Tanzania local time`);
  assert.equal(schedule.jitter, 15, `${name} must use the Hobby-compatible 15-minute window`);
  assert.match(schedule.schedule, /^\S+\s+\S+\s+\S+\s+\S+\s+\S+$/, `${name} must use a five-field cron expression`);
  assert.ok(existsSync(`src/app${schedule.path}/route.ts`), `missing route for ${schedule.path}`);
  const source = readFileSync(`src/app${schedule.path}/route.ts`, "utf8");
  assert.match(source, /getCronAuthorizationFailure\(request\)/, `${schedule.path} must use shared auth validation`);
  assert.match(source, /beginAutomationRun\(/, `${schedule.path} must acquire an execution lock`);
  assert.match(source, /already_running/i, `${schedule.path} must skip overlapping executions`);
  assert.match(source, /export async function GET\(/, `${schedule.path} must expose GET`);
  assert.doesNotMatch(source, /export async function POST\(/, `${schedule.path} must not expose an unnecessary POST trigger`);
}

const automation = readFileSync("src/modules/website/infrastructure/automation-runs.ts", "utf8");
assert.match(automation, /ON CONFLICT \(automation_key\) WHERE status='running' DO NOTHING/, "run acquisition must be concurrency-safe");
assert.match(automation, /2 hours/, "stale runs must be recovered");
const lockMigration = readFileSync("database/migrations/0041_cron_run_concurrency.sql", "utf8");
assert.match(lockMigration, /CREATE UNIQUE INDEX IF NOT EXISTS automation_runs_one_active_per_key_idx/, "database must enforce one active run per job");
assert.match(lockMigration, /active_rank > 1/, "migration must recover existing duplicate active rows");

const example = readFileSync(".env.example", "utf8");
assert.match(example, /^CRON_SECRET=/m, "local setup must document CRON_SECRET");

console.log("PASS: cron authentication, four Schedules, route protection, run locking, and migration policy assertions.");

