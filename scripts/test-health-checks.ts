import assert from "node:assert/strict";
import { evaluateHealthChecks } from "../src/lib/observability/health-check";
import type { OperationalHealthRecovery } from "../src/lib/observability/operational-events";

async function main() {
  const originalError = console.error;
  const events: Array<Record<string, unknown>> = [];
  const recoveries: OperationalHealthRecovery[] = [];
  const recordRecovery = async (input: OperationalHealthRecovery) => {
    recoveries.push(input);
  };
  console.error = (...args: unknown[]) => {
    const raw = args.map(String).join(" ");
    events.push(JSON.parse(raw) as Record<string, unknown>);
  };

  try {
    const healthy = await evaluateHealthChecks(async () => 1, async () => true, undefined, recordRecovery);
    assert.deepEqual(healthy, {
      status: "ok",
      application: "fpct-ararat-city-church",
      database: "connected",
      mediaStorage: "available",
      httpStatus: 200,
    });
    assert.equal(events.length, 0, "healthy probes must not emit failure events");
    assert.deepEqual(recoveries.map((item) => item.operation).sort(), ["database", "media_storage"],
      "successful probes must request recovery of their matching dependency incidents");

    recoveries.length = 0;
    const databaseFailure = await evaluateHealthChecks(
      async () => { throw new Error("database password=private-token"); },
      async () => true,
      undefined,
      recordRecovery,
    );
    assert.equal(databaseFailure.httpStatus, 503);
    assert.equal(databaseFailure.database, "unavailable");
    assert.equal(databaseFailure.mediaStorage, "available");
    assert.equal(events.length, 1);
    assert.equal(events[0]?.event, "health_check_failed");
    assert.equal(events[0]?.operation, "database");
    assert.deepEqual(recoveries.map((item) => item.operation), ["media_storage"],
      "a failed database probe must not resolve its incident");

    events.length = 0;
    recoveries.length = 0;
    const storageFailure = await evaluateHealthChecks(
      async () => 1,
      async () => { throw new Error("bucket=private-media object=member-file"); },
      undefined,
      recordRecovery,
    );
    assert.equal(storageFailure.httpStatus, 503);
    assert.equal(storageFailure.database, "connected");
    assert.equal(storageFailure.mediaStorage, "unavailable");
    assert.equal(events.length, 1);
    assert.equal(events[0]?.event, "health_check_failed");
    assert.equal(events[0]?.operation, "media_storage");
    assert.deepEqual(recoveries.map((item) => item.operation), ["database"],
      "a failed storage probe must not resolve its incident");

    events.length = 0;
    recoveries.length = 0;
    const dualFailure = await evaluateHealthChecks(
      async () => { throw new Error("db-secret"); },
      async () => { throw new Error("storage-secret"); },
      undefined,
      recordRecovery,
    );
    assert.equal(dualFailure.httpStatus, 503);
    assert.equal(dualFailure.database, "unavailable");
    assert.equal(dualFailure.mediaStorage, "unavailable");
    assert.equal(events.length, 2);
    assert.deepEqual(events.map((event) => event.operation).sort(), ["database", "media_storage"]);
    assert.equal(recoveries.length, 0, "failed dependencies must never be marked recovered");

    events.length = 0;
    const recoveryBookkeepingFailure = await evaluateHealthChecks(
      async () => 1,
      async () => true,
      undefined,
      async () => { throw new Error("private database details"); },
    );
    assert.equal(recoveryBookkeepingFailure.httpStatus, 200,
      "incident-resolution bookkeeping must not turn a successful dependency probe into an outage");
    assert.equal(recoveryBookkeepingFailure.database, "connected");
    assert.equal(events.length, 2, "failed recovery bookkeeping emits only sanitized metadata");
    assert.ok(events.every((event) => event.event === "operational_alert_resolution_failed"));

    const serializedEvents = JSON.stringify(events);
    for (const forbidden of ["db-secret", "storage-secret", "private-token", "private-media", "member-file", "private database details"]) {
      assert.equal(serializedEvents.includes(forbidden), false, `health event leaked ${forbidden}`);
    }

    console.log("PASS healthy database and media probes return HTTP 200");
    console.log("PASS successful probes request resolution of matching dependency incidents");
    console.log("PASS database-only, storage-only and combined failures return HTTP 503");
    console.log("PASS failed dependencies are never marked recovered");
    console.log("PASS recovery bookkeeping failure does not misreport a healthy dependency");
    console.log("PASS operational events contain only sanitized metadata");
  } finally {
    console.error = originalError;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
