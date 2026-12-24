import assert from "node:assert/strict";
import { config } from "dotenv";
import { Pool } from "pg";
import { NextResponse } from "next/server";

async function main() {
  config({ path: ".env.local", override: true });
  const connectionString = process.env.DATABASE_MIGRATION_URL;
  assert.ok(connectionString, "DATABASE_MIGRATION_URL is required.");
  assert.ok(["localhost", "127.0.0.1", "::1"].includes(new URL(connectionString).hostname), "Refusing to run outside local PostgreSQL.");

  const pool = new Pool({ connectionString, max: 3, connectionTimeoutMillis: 3000 });
  const first = await pool.connect();
  const second = await pool.connect();
  const third = await pool.connect();
  let thirdReleased = false;
  const job = "cron_lock_test_" + Date.now().toString(36);

  try {
    const { tryAcquireCronLock, withCronLock } = await import("../src/lib/cron-lock");

    await first.query("BEGIN");
    assert.equal(await tryAcquireCronLock(first, job), true, "First process should acquire the lock.");
    await second.query("BEGIN");
    assert.equal(await tryAcquireCronLock(second, job), false, "Concurrent process must not acquire the same lock.");
    await second.query("ROLLBACK");
    await second.query("BEGIN");
    assert.equal(await tryAcquireCronLock(second, job + "_other"), true, "Different jobs must run independently.");
    await second.query("COMMIT");
    await first.query("COMMIT");
    await second.query("BEGIN");
    assert.equal(await tryAcquireCronLock(second, job), true, "A committed lock transaction must become available.");
    await second.query("COMMIT");

    await first.query("BEGIN");
    assert.equal(await tryAcquireCronLock(first, job + "_cross_role"), true);
    const crossRoleOverlap = await withCronLock(job + "_cross_role", async () => NextResponse.json({ shouldNotRun: true }));
    assert.equal(crossRoleOverlap.status, 409, "Runtime and migration connections to the same database must share the lock namespace.");
    await first.query("COMMIT");

    await third.query("BEGIN");
    assert.equal(await tryAcquireCronLock(third, job + "_disconnect"), true);
    third.release(new Error("Simulate an invocation losing its database session."));
    thirdReleased = true;
    await second.query("BEGIN");
    assert.equal(await tryAcquireCronLock(second, job + "_disconnect"), true, "Disconnecting a lock owner must release its transaction lock.");
    await second.query("COMMIT");

    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    let releaseWork!: () => void;
    const gate = new Promise<void>((resolve) => { releaseWork = resolve; });
    const wrappedJob = job + "_wrapper";
    const firstRun = withCronLock(wrappedJob, async () => {
      markStarted();
      await gate;
      return NextResponse.json({ ok: true });
    });

    await started;
    const overlappingRun = await withCronLock(wrappedJob, async () => NextResponse.json({ shouldNotRun: true }));
    assert.equal(overlappingRun.status, 409, "The wrapper must reject a concurrent invocation.");
    assert.equal(overlappingRun.headers.get("retry-after"), "60");
    releaseWork();
    assert.equal((await firstRun).status, 200);
    assert.equal((await withCronLock(wrappedJob, async () => NextResponse.json({ ok: true }))).status, 200, "The wrapper must release the lock after successful work.");

    const failingJob = job + "_failure";
    const failed = await withCronLock(failingJob, async () => { throw new Error("simulated job failure"); });
    assert.equal(failed.status, 503);
    assert.equal((await withCronLock(failingJob, async () => NextResponse.json({ ok: true }))).status, 200, "The wrapper must release the lock after failed work.");

    let discarded = false;
    const fakeClient = {
      query: async (sql: string) => {
        if (sql === "SELECT pg_try_advisory_xact_lock(hashtext('fpct-cron'), hashtext($1)) AS acquired") return { rows: [{ acquired: true }] };
        if (sql === "COMMIT") throw new Error("simulated commit failure");
        if (sql === "ROLLBACK") throw new Error("simulated rollback failure");
        return { rows: [] };
      },
      release: (error?: Error | boolean) => { discarded = error instanceof Error; },
    };
    const releaseFailureResponse = await withCronLock(
      job + "_release_failure",
      async () => NextResponse.json({ ok: true }),
      { connect: async () => fakeClient } as never,
    );
    assert.equal(releaseFailureResponse.status, 503);
    assert.equal(discarded, true, "A connection with an uncertain lock transaction must be discarded, not returned to the pool.");

    const unavailable = await withCronLock(
      job + "_connect_failure",
      async () => NextResponse.json({ ok: true }),
      { connect: async () => { throw new Error("simulated pool outage"); } } as never,
    );
    assert.equal(unavailable.status, 503);

    console.log("PASS transaction-scoped PostgreSQL advisory locks prevent overlapping same-job runs across independent connections");
    console.log("PASS distinct job locks are independent; runtime/migration roles share locks; commit/rollback and lost-session cleanup work");
    console.log("PASS wrapper returns 409 for overlap and releases locks after success or job failure");
    console.log("PASS uncertain transaction cleanup discards the connection; pool connection failure fails closed");
  } finally {
    first.release();
    second.release();
    if (!thirdReleased) third.release();
    await pool.end();
    const { databasePool } = await import("../src/lib/auth");
    await databasePool.end();
  }
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
