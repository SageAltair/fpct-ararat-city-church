import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import { Pool } from "pg";

async function main() {
  config({ path: ".env.local", override: true });
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  const runtimeUrl = process.env.DATABASE_URL;
  assert.ok(migrationUrl && runtimeUrl, "Local DATABASE_URL and DATABASE_MIGRATION_URL are required.");
  const parsed = new URL(migrationUrl);
  const runtimeParsed = new URL(runtimeUrl);
  const localHosts = ["127.0.0.1", "localhost", "::1"];
  assert.ok(localHosts.includes(parsed.hostname) && localHosts.includes(runtimeParsed.hostname), "Refusing to run outside local PostgreSQL.");

  const schema = "fpct_append_only_test_" + randomUUID().replaceAll("-", "").slice(0, 16);
  const adminPool = new Pool({ connectionString: migrationUrl, max: 1, connectionTimeoutMillis: 3000 });
  const runtimePool = new Pool({ connectionString: runtimeUrl, max: 1, connectionTimeoutMillis: 3000 });
  let created = false;
  let client: import("pg").PoolClient | undefined;
  try {
    await adminPool.query('CREATE SCHEMA "' + schema + '"');
    created = true;
    for (const table of ["visitor_follow_ups", "pastoral_case_notes", "web_engagement_events"]) {
      await adminPool.query('CREATE TABLE "' + schema + '"."' + table + '" (id integer PRIMARY KEY, payload text NOT NULL)');
    }
    await adminPool.query('GRANT USAGE ON SCHEMA "' + schema + '" TO fpct_local_app');
    await adminPool.query('GRANT SELECT, INSERT, UPDATE ON "' + schema + '"."visitor_follow_ups", "' + schema + '"."pastoral_case_notes" TO fpct_local_app');
    await adminPool.query('GRANT SELECT, INSERT, UPDATE, DELETE ON "' + schema + '"."web_engagement_events" TO fpct_local_app');
    const migrationSql = await readFile("database/migrations/0041_restrict_append_only_updates.sql", "utf8");
    assert.match(migrationSql, /REVOKE UPDATE ON app\.visitor_follow_ups, app\.pastoral_case_notes, app\.web_engagement_events/);
    await adminPool.query(migrationSql.replaceAll("app.", '"' + schema + '".'));

    client = await runtimePool.connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE fpct_local_app");
    for (const table of ["visitor_follow_ups", "pastoral_case_notes", "web_engagement_events"]) {
      const qualified = '"' + schema + '"."' + table + '"';
      const privilegeResult: import("pg").QueryResult<{ can_read: boolean; can_insert: boolean; can_update: boolean }> = await client.query(
        "SELECT has_table_privilege(current_user,$1,'SELECT') AS can_read, has_table_privilege(current_user,$1,'INSERT') AS can_insert, has_table_privilege(current_user,$1,'UPDATE') AS can_update",
        [schema + "." + table],
      );
      assert.equal(privilegeResult.rows[0]?.can_read, true, table + " should remain readable.");
      assert.equal(privilegeResult.rows[0]?.can_insert, true, table + " should remain appendable.");
      assert.equal(privilegeResult.rows[0]?.can_update, false, table + " must not be editable.");

      await client.query("INSERT INTO " + qualified + "(id,payload) VALUES (1,'original')");
      await client.query("SAVEPOINT update_probe");
      let denied = false;
      try {
        await client.query("UPDATE " + qualified + " SET payload='tampered' WHERE id=1");
      } catch (error) {
        denied = (error as { code?: string }).code === "42501";
        await client.query("ROLLBACK TO SAVEPOINT update_probe");
      }
      assert.equal(denied, true, table + " must reject UPDATE with insufficient_privilege.");
      await client.query("RELEASE SAVEPOINT update_probe");
    }

    await client.query("ROLLBACK");
    client.release();
    client = undefined;

    console.log("PASS: runtime role can read and append all three history tables");
    console.log("PASS: runtime role is denied UPDATE on visitor follow-ups, pastoral notes and web engagement events");
  } finally {
    if (client) { await client.query("ROLLBACK").catch(() => undefined); client.release(); }
    if (created) await adminPool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    await runtimePool.end();
    await adminPool.end();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
