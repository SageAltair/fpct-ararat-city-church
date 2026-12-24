import assert from "node:assert/strict";
import { config } from "dotenv";

async function main() {
  config({ path: ".env.local", override: true });
  const runtimeUrl = process.env.DATABASE_URL;
  assert.ok(runtimeUrl, "DATABASE_URL is required.");
  assert.ok(["localhost", "127.0.0.1", "::1"].includes(new URL(runtimeUrl).hostname), "Refusing to run outside local PostgreSQL.");

  const { beginAutomationRun, finishAutomationRun } = await import("../src/modules/website/infrastructure/automation-runs");
  const { databasePool } = await import("../src/lib/auth");
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const db = {
    query: async (sql: string, values: unknown[] = []) => {
      calls.push({ sql, values });
      return sql.startsWith("INSERT") ? { rows: [{ id: "run-test-id" }], rowCount: 1 } : { rows: [], rowCount: 1 };
    },
  };

  const id = await beginAutomationRun("test_job", db as never);
  assert.equal(id, "run-test-id");
  await finishAutomationRun(id, "succeeded", { processed: 3 }, null, db as never);
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /INSERT INTO app\.automation_runs/);
  assert.match(calls[1].sql, /status='running'/);
  assert.equal(calls[1].values[1], "succeeded");
  await assert.rejects(beginAutomationRun("test_job", { query: async () => { throw new Error("database unavailable"); } } as never), /database unavailable/);
  await assert.rejects(finishAutomationRun("missing-run", "succeeded", {}, null, { query: async () => ({ rows: [], rowCount: 0 }) } as never), /completion was not recorded/);

  const client = await databasePool.connect();
  let inTransaction = false;
  try {
    await client.query("BEGIN");
    inTransaction = true;
    const actualId = await beginAutomationRun("cron_test_" + Date.now().toString(36), client);
    await finishAutomationRun(actualId, "succeeded", { probe: true }, null, client);
    const persisted = await client.query<{ status: string; result: { probe?: boolean } }>(
      "SELECT status, result FROM app.automation_runs WHERE id=$1",
      [actualId],
    );
    assert.equal(persisted.rows[0]?.status, "succeeded");
    assert.equal(persisted.rows[0]?.result.probe, true);
    await client.query("ROLLBACK");
    inTransaction = false;
    const rolledBack = await client.query("SELECT id FROM app.automation_runs WHERE id=$1", [actualId]);
    assert.equal(rolledBack.rowCount, 0, "The database-backed probe must leave no persistent test row.");
  } finally {
    if (inTransaction) await client.query("ROLLBACK").catch(() => undefined);
    client.release();
    await databasePool.end();
  }

  console.log("PASS automation run start/completion failures cannot be silently ignored");
  console.log("PASS local runtime role can insert and complete automation history; test transaction rolled back cleanly");
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
