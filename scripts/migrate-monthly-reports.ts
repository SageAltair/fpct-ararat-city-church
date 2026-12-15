import { config } from "dotenv";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";

config({ path: ".env.local" });
const migrations = ["0016_monthly_report_delivery.sql", "0017_monthly_report_recipients.sql"];

async function main() {
  const connectionString = process.env.DATABASE_MIGRATION_URL;
  if (!connectionString) throw new Error("DATABASE_MIGRATION_URL is required.");
  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    for (const file of migrations) {
      const sql = await readFile(path.join(process.cwd(), "database", "migrations", file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("COMMIT");
        console.log("Applied " + file);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}
void main().catch((error) => { console.error("Monthly reports migrations failed:", error); process.exitCode = 1; });
