import assert from "node:assert/strict";
import { evaluateHealthChecks } from "../src/lib/observability/health-check";

async function main() {
  const originalError = console.error;
  const events: Array<Record<string, unknown>> = [];
  console.error = (...args: unknown[]) => {
    const raw = args.map(String).join(" ");
    events.push(JSON.parse(raw) as Record<string, unknown>);
  };

  try {
    const healthy = await evaluateHealthChecks(async () => 1, async () => true);
    assert.deepEqual(healthy, {
      status: "ok",
      application: "fpct-ararat-city-church",
      database: "connected",
      mediaStorage: "available",
      httpStatus: 200,
    });
    assert.equal(events.length, 0, "healthy probes must not emit failure events");

    const databaseFailure = await evaluateHealthChecks(
      async () => { throw new Error("database password=private-token"); },
      async () => true,
    );
    assert.equal(databaseFailure.httpStatus, 503);
    assert.equal(databaseFailure.database, "unavailable");
    assert.equal(databaseFailure.mediaStorage, "available");
    assert.equal(events.length, 1);
    assert.equal(events[0]?.event, "health_check_failed");
    assert.equal(events[0]?.operation, "database");

    events.length = 0;
    const storageFailure = await evaluateHealthChecks(
      async () => 1,
      async () => { throw new Error("bucket=private-media object=member-file"); },
    );
    assert.equal(storageFailure.httpStatus, 503);
    assert.equal(storageFailure.database, "connected");
    assert.equal(storageFailure.mediaStorage, "unavailable");
    assert.equal(events.length, 1);
    assert.equal(events[0]?.event, "health_check_failed");
    assert.equal(events[0]?.operation, "media_storage");

    events.length = 0;
    const dualFailure = await evaluateHealthChecks(
      async () => { throw new Error("db-secret"); },
      async () => { throw new Error("storage-secret"); },
    );
    assert.equal(dualFailure.httpStatus, 503);
    assert.equal(dualFailure.database, "unavailable");
    assert.equal(dualFailure.mediaStorage, "unavailable");
    assert.equal(events.length, 2);
    assert.deepEqual(events.map((event) => event.operation).sort(), ["database", "media_storage"]);

    const serializedEvents = JSON.stringify(events);
    for (const forbidden of ["db-secret", "storage-secret", "private-token", "private-media", "member-file"]) {
      assert.equal(serializedEvents.includes(forbidden), false, `health event leaked ${forbidden}`);
    }

    console.log("PASS healthy database and media probes return HTTP 200 without failure events");
    console.log("PASS database-only, storage-only and combined failures return HTTP 503");
    console.log("PASS each failed dependency emits one allowlisted privacy-safe event");
  } finally {
    console.error = originalError;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
