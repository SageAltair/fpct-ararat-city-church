import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import { Pool } from "pg";

async function main() {
  config({ path: ".env.local", override: true });
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  assert.ok(migrationUrl, "DATABASE_MIGRATION_URL is required.");
  assert.ok(["localhost", "127.0.0.1", "::1"].includes(new URL(migrationUrl).hostname), "Refusing to run outside local PostgreSQL.");
  const pool = new Pool({ connectionString: migrationUrl, max: 1, connectionTimeoutMillis: 3000 });
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const validSchema = "fpct_expense_sod_" + suffix;
  const invalidSchema = "fpct_expense_sod_bad_" + suffix;
  const migration = (await readFile("database/migrations/0043_expense_three_person_separation.sql", "utf8"));
  const createTable = (schema: string) => pool.query(`CREATE SCHEMA "${schema}"; CREATE TABLE "${schema}".expenses (id serial PRIMARY KEY, submitted_by text NOT NULL, approved_by text, paid_by text, CHECK (approved_by IS NULL OR approved_by <> submitted_by))`);
  try {
    await createTable(validSchema);
    await pool.query(migration.replaceAll("app.", '"' + validSchema + '".'));
    await pool.query(`INSERT INTO "${validSchema}".expenses(submitted_by,approved_by,paid_by) VALUES('maker','checker','payer')`);
    await pool.query(migration.replaceAll("app.", '"' + validSchema + '".')); // Reapplying the additive migration is safe.
    await assert.rejects(
      pool.query(`INSERT INTO "${validSchema}".expenses(submitted_by,approved_by,paid_by) VALUES('maker','checker','maker')`),
      (error: { code?: string }) => error.code === "23514",
    );
    await assert.rejects(
      pool.query(`INSERT INTO "${validSchema}".expenses(submitted_by,approved_by,paid_by) VALUES('maker','checker','checker')`),
      (error: { code?: string }) => error.code === "23514",
    );
    await assert.rejects(
      pool.query(`INSERT INTO "${validSchema}".expenses(submitted_by,approved_by,paid_by) VALUES('maker',NULL,'payer')`),
      (error: { code?: string }) => error.code === "23514",
    );

    await createTable(invalidSchema);
    await pool.query(`INSERT INTO "${invalidSchema}".expenses(submitted_by,approved_by,paid_by) VALUES('maker','checker','checker')`);
    await assert.rejects(
      pool.query(migration.replaceAll("app.", '"' + invalidSchema + '".')),
      /Expense separation-of-duties reconciliation required/,
    );
    console.log("PASS three-person expense separation: submitter, approver and payer must be distinct");
    console.log("PASS migration preflight refuses to add constraints over conflicting historical rows");
  } finally {
    await pool.query(`DROP SCHEMA IF EXISTS "${validSchema}" CASCADE`);
    await pool.query(`DROP SCHEMA IF EXISTS "${invalidSchema}" CASCADE`);
    await pool.end();
  }
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
