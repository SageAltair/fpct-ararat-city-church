import { config } from "dotenv";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";

config({ path: ".env.local" });

async function main() {
  const connectionString = process.env.DATABASE_MIGRATION_URL;
  if (!connectionString) {
    throw new Error("DATABASE_MIGRATION_URL is required to run church database migrations.");
  }

  const pool = new Pool({ connectionString, max: 2 });
  try {
    const client = await pool.connect();
    try {
      const directory = path.join(process.cwd(), "database", "migrations");
      const files = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();

      for (const file of files) {
        const sql = await readFile(path.join(directory, file), "utf8");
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

      await client.query(
        'GRANT USAGE ON SCHEMA public TO fpct_local_app; ' +
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user", public.session, public.account, public.verification TO fpct_local_app; ' +
        "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fpct_local_app; " +
        "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fpct_local_app; " +
        "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app; " +
        "GRANT USAGE ON SCHEMA app TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.member_profiles TO fpct_local_app; " +
        "GRANT SELECT, INSERT ON app.audit_log TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE, DELETE ON app.members TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.visitors TO fpct_local_app; " +
        "GRANT SELECT, INSERT ON app.visitor_follow_ups TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.attendance_sessions TO fpct_local_app; " +
        "GRANT SELECT, INSERT ON app.attendance_records TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.ministries, app.ministry_assignments, app.ministry_activities TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.prayer_requests, app.pastoral_cases, app.pastoral_case_notes, app.discipleship_paths, app.discipleship_enrollments, app.discipleship_check_ins TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.service_requests TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.church_events, app.event_registrations, app.sermons, app.media_assets TO fpct_local_app; " +
        "GRANT SELECT, INSERT, UPDATE ON app.giving_funds, app.giving_records, app.expense_categories, app.expenses TO fpct_local_app; " +
        "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO fpct_local_app; " +
        "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app GRANT SELECT, INSERT, UPDATE ON TABLES TO fpct_local_app; " +
        "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app;"
      );
      console.log("Runtime grants applied: Better Auth tables and church data. Audit log remains append-only.");
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

void main().catch((error) => {
  console.error("Church database migration failed:", error);
  process.exitCode = 1;
});
