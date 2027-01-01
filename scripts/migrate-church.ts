import { config } from "dotenv";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { isMigrationChecksumCompatible, migrationChecksum, normalizeMigrationSql } from "./migration-checksum";
import { FINANCE_0024_MANIFEST_HASH, isFinance0024ApprovalValid, verifyFinance0024CatalogAttestation } from "./migration-0024-catalog-attestation";
import { SERMON_0048_MANIFEST_HASH, isSermon0048ApprovalValid, verifySermon0048CatalogAttestation } from "./migration-0048-catalog-attestation";
import { Pool, type PoolClient } from "pg";

const selectedEnvFile = process.env.FPCT_ENV_FILE ?? ".env.local";
const envResult = config({ path: selectedEnvFile, override: true });
if (envResult.error) throw new Error("Unable to load selected environment file: " + selectedEnvFile, { cause: envResult.error });
const LOCK_KEY = "fpct:church:schema-migrations";
const NAME_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;

type Migration = { name: string; sql: string; checksum: string };

async function loadMigrations(directory: string): Promise<Migration[]> {
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  if (!names.length) throw new Error("No church SQL migrations found.");
  const result: Migration[] = [];
  for (const name of names) {
    if (!NAME_PATTERN.test(name)) throw new Error("Invalid migration filename: " + name);
    const rawSql = await readFile(path.join(directory, name), "utf8");
    const sql = normalizeMigrationSql(rawSql);
    if (!sql.trim()) throw new Error("Empty migration: " + name);
    result.push({ name, sql, checksum: migrationChecksum(sql) });
  }
  const versions = result.map((item) => Number(item.name.slice(0, 4)));
  if (new Set(versions).size !== versions.length) throw new Error("Duplicate migration version.");
  return result;
}

async function ensureLedger(client: PoolClient) {
  await client.query("CREATE SCHEMA IF NOT EXISTS app");
  await client.query(
    "CREATE TABLE IF NOT EXISTS app.schema_migrations (" +
    "name text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now(), " +
    "execution_ms integer NOT NULL DEFAULT 0 CHECK (execution_ms >= 0), applied_by text NOT NULL DEFAULT current_user)"
  );
}

async function verifyLedger(client: PoolClient, migrations: Migration[]) {
  const rows = await client.query<{ name: string; checksum: string }>(
    "SELECT name, checksum FROM app.schema_migrations ORDER BY name"
  );
  const known = new Map(migrations.map((item) => [item.name, item]));
  const appliedVersions = new Set<number>();
  for (const row of rows.rows) {
    const migration = known.get(row.name);
    if (!migration) throw new Error("Unknown migration in database ledger: " + row.name);
    if (!isMigrationChecksumCompatible(row.name, migration.checksum, row.checksum)) {
      if (row.name !== "0024_financial_period_controls.sql" && row.name !== "0048_sermon_featured_image.sql") {
        throw new Error("Checksum mismatch for " + row.name + ". Never edit an applied migration; create a new migration.");
      }
      if (row.name === "0048_sermon_featured_image.sql") {
        await verifySermon0048CatalogAttestation(client, migration.checksum, row.checksum);
        if (!isSermon0048ApprovalValid(process.env.FPCT_APPROVE_0048_CATALOG_ATTESTATION)) {
          throw new Error(
            "0048 schema attestation passed, but migration history remains blocked pending explicit approval. " +
            "Set FPCT_APPROVE_0048_CATALOG_ATTESTATION=" + SERMON_0048_MANIFEST_HASH +
            " only after accepting that catalog evidence does not prove the exact historical SQL source."
          );
        }
      } else {
        await verifyFinance0024CatalogAttestation(client, migration.checksum, row.checksum);
      }
      if (row.name === "0024_financial_period_controls.sql" && !isFinance0024ApprovalValid(process.env.FPCT_APPROVE_0024_CATALOG_ATTESTATION)) {
        throw new Error(
          "0024 schema attestation passed, but migration history remains blocked pending explicit approval. " +
          "Set FPCT_APPROVE_0024_CATALOG_ATTESTATION=" + FINANCE_0024_MANIFEST_HASH +
          " only after accepting that catalog evidence does not prove the exact historical SQL source."
        );
      }
    }
    appliedVersions.add(Number(row.name.slice(0, 4)));
  }
  const highestApplied = Math.max(0, ...appliedVersions);
  for (let version = 1; version <= highestApplied; version += 1) {
    if (!appliedVersions.has(version)) {
      throw new Error("Migration history has a gap at version " + String(version).padStart(4, "0") + ". Reconcile the ledger before applying more migrations.");
    }
  }
  return new Set(rows.rows.map((row) => row.name));
}

async function validateExistingSchema(client: PoolClient, migrations: Migration[]) {
  const expected = new Set<string>();
  for (const migration of migrations) {
    for (const match of migration.sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+app\.([a-z_][a-z0-9_]*)/gi)) expected.add(match[1]);
  }
  const missing: string[] = [];
  for (const table of expected) {
    const result = await client.query<{ exists: boolean }>(
      "SELECT to_regclass($1) IS NOT NULL AS exists", ["app." + table]
    );
    if (!result.rows[0]?.exists) missing.push("app." + table);
  }
  if (missing.length) throw new Error("Baseline refused. Missing expected tables: " + missing.join(", "));

  const auth = await client.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[])",
    [["user", "account", "session", "verification"]]
  );
  const authNames = new Set(auth.rows.map((row) => row.table_name));
  const missingAuth = ["user", "account", "session", "verification"].filter((name) => !authNames.has(name));
  if (missingAuth.length) throw new Error("Baseline refused. Missing Better Auth tables: " + missingAuth.join(", "));

  const constraints = [["app.members", "members_email_consent_timestamp"], ["app.sermons", "sermons_language_check"]];
  for (const [table, name] of constraints) {
    const found = await client.query(
      "SELECT 1 FROM pg_constraint WHERE conrelid=$1::regclass AND conname=$2", [table, name]
    );
    if (found.rowCount !== 1) throw new Error("Baseline refused. Missing constraint: " + name);
  }
  const legacy = await client.query<{ count: string }>(
    "SELECT count(*)::text AS count FROM app.sermons WHERE language='both' OR language IS NULL OR language NOT IN ('sw','en')"
  );
  if (Number(legacy.rows[0]?.count ?? 0) > 0) {
    throw new Error("Baseline refused. Legacy or invalid sermon language values remain.");
  }
}

async function syncRuntimeGrants(client: PoolClient) {
  const statements = [
    'GRANT USAGE ON SCHEMA public TO fpct_local_app',
    'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user", public.session, public.account, public.verification, public."rateLimit" TO fpct_local_app',
    "GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.public_api_rate_limits TO fpct_local_app",
    "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fpct_local_app",
    "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fpct_local_app",
    "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app",
    "GRANT USAGE ON SCHEMA app TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.member_profiles TO fpct_local_app",
    "GRANT SELECT, INSERT ON app.audit_log TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON app.members TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.visitors TO fpct_local_app",
    "GRANT SELECT, INSERT ON app.visitor_follow_ups TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.attendance_sessions TO fpct_local_app",
    "GRANT SELECT, INSERT ON app.attendance_records TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.ministries, app.ministry_assignments, app.ministry_activities TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.prayer_requests, app.pastoral_cases, app.pastoral_case_notes, app.discipleship_paths, app.discipleship_enrollments, app.discipleship_check_ins TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.service_requests TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.email_campaigns, app.email_campaign_recipients TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON app.media_assets TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.church_events, app.event_registrations, app.sermons TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.giving_funds, app.giving_records, app.expense_categories, app.expenses TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.finance_period_closings TO fpct_local_app",
    "GRANT SELECT, INSERT, UPDATE ON app.automation_runs TO fpct_local_app",
    "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO fpct_local_app",
    "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app GRANT SELECT, INSERT, UPDATE ON TABLES TO fpct_local_app",
    "ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app",
    "REVOKE UPDATE ON app.visitor_follow_ups, app.pastoral_case_notes, app.web_engagement_events FROM fpct_local_app"
  ];
  const settingsTable = await client.query("SELECT to_regclass('app.church_settings') IS NOT NULL AS exists");
  if (settingsTable.rows[0]?.exists) await client.query("GRANT SELECT, INSERT, UPDATE ON app.church_settings TO fpct_local_app");
  await client.query("BEGIN");
  try {
    for (const statement of statements) await client.query(statement);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function main() {
  const mode = process.argv[2] ?? "apply";
  if (!["apply", "--status", "--baseline-existing"].includes(mode)) {
    throw new Error("Usage: pnpm db:migrate:church [--status|--baseline-existing [--through=NNNN]]");
  }
  const connectionString = process.env.DATABASE_MIGRATION_URL ?? (mode === "--status" ? process.env.DATABASE_URL : undefined);
  if (!connectionString) {
    throw new Error(mode === "--status"
      ? "DATABASE_URL or DATABASE_MIGRATION_URL is required for read-only migration status."
      : "DATABASE_MIGRATION_URL is required for schema changes.");
  }
  const databaseConnectionUrl = new URL(connectionString);
  databaseConnectionUrl.searchParams.delete("sslmode");
  databaseConnectionUrl.searchParams.delete("sslrootcert");
  const databaseSslEnabled = process.env.DATABASE_SSL === "true";
  const databaseSslCaPath = process.env.DATABASE_SSL_CA?.trim();
  const databaseSsl = databaseSslEnabled
    ? { ...(databaseSslCaPath ? { ca: readFileSync(databaseSslCaPath, "utf8") } : {}), rejectUnauthorized: true }
    : false;
  const migrations = await loadMigrations(path.join(process.cwd(), "database", "migrations"));
  const throughArg = process.argv.find((arg) => arg.startsWith("--through="));
  const throughVersion = throughArg ? Number(throughArg.slice("--through=".length)) : undefined;
  if (throughArg && (mode !== "--baseline-existing" || !Number.isInteger(throughVersion) || !migrations.some((item) => Number(item.name.slice(0,4)) === throughVersion))) throw new Error("--through=NNNN is only valid with --baseline-existing and must match an existing migration version.");
  const baselineMigrations = throughVersion === undefined ? migrations : migrations.filter((item) => Number(item.name.slice(0,4)) <= throughVersion);
  const pool = new Pool({ connectionString: databaseConnectionUrl.toString(), max: 1, connectionTimeoutMillis: 5000, ssl: databaseSsl });
  const client = await pool.connect();
  let locked = false;
  try {
    if (mode === "--status") {
      const exists = await client.query("SELECT to_regclass('app.schema_migrations') IS NOT NULL AS exists");
      if (!exists.rows[0]?.exists) {
        console.log("No migration ledger exists. No schema changes made.");
        return;
      }
      const applied = await verifyLedger(client, migrations);
      console.log("Migration status: " + applied.size + " applied, " + (migrations.length - applied.size) + " pending.");
      for (const item of migrations) console.log((applied.has(item.name) ? "APPLIED " : "PENDING ") + item.name);
      return;
    }

    await client.query("SELECT pg_advisory_lock(hashtext($1)::bigint)", [LOCK_KEY]);
    locked = true;
    await ensureLedger(client);

    if (mode === "--baseline-existing") {
      const applied = await verifyLedger(client, migrations);
      if (applied.size) throw new Error("Baseline refused: ledger already contains migration records.");
      await validateExistingSchema(client, baselineMigrations);
      await client.query("BEGIN");
      try {
        for (const item of baselineMigrations) {
          await client.query(
            "INSERT INTO app.schema_migrations(name,checksum,execution_ms) VALUES ($1,$2,0)",
            [item.name, item.checksum]
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      console.log("Recorded baseline for " + baselineMigrations.length + " existing migrations" + (throughVersion === undefined ? "" : " through version " + throughVersion) + ". No migration SQL was executed.");
    } else {
      const applied = await verifyLedger(client, migrations);
      const existing = await client.query(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='app' AND table_name <> 'schema_migrations') AS exists"
      );
      if (!applied.size && existing.rows[0]?.exists) {
        throw new Error("Existing church schema has no migration history. Inspect it, then explicitly run --baseline-existing. Nothing was applied.");
      }
      for (const item of migrations) {
        if (applied.has(item.name)) continue;
        const started = Date.now();
        await client.query("BEGIN");
        try {
          await client.query(item.sql);
          await client.query(
            "INSERT INTO app.schema_migrations(name,checksum,execution_ms) VALUES ($1,$2,$3)",
            [item.name, item.checksum, Math.max(0, Date.now() - started)]
          );
          await client.query("COMMIT");
          console.log("Applied " + item.name);
        } catch (error) {
          await client.query("ROLLBACK");
          throw new Error("Migration failed: " + item.name, { cause: error });
        }
      }
      console.log("All church migrations are up to date.");
    }
    await syncRuntimeGrants(client);
    console.log("Runtime grants synchronized.");
  } finally {
    if (locked) await client.query("SELECT pg_advisory_unlock(hashtext($1)::bigint)", [LOCK_KEY]).catch(() => undefined);
    client.release();
    await pool.end();
  }
}

void main().catch((error) => {
  console.error("Church database migration failed:", error);
  if (error instanceof Error && error.cause) console.error("Cause:", error.cause);
  process.exitCode = 1;
});
