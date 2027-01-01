import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import { Pool } from "pg";
import { betterAuth } from "better-auth";

async function main() {
  config({ path: ".env.local", override: true });

  const runtimeUrl = process.env.DATABASE_URL;
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  assert.ok(runtimeUrl && migrationUrl && secret, "Local DATABASE_URL, DATABASE_MIGRATION_URL and BETTER_AUTH_SECRET are required.");

  const runtime = new URL(runtimeUrl);
  const migration = new URL(migrationUrl);
  const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  assert.ok(localHosts.has(runtime.hostname) && localHosts.has(migration.hostname), "Refusing to run: this integration test is restricted to a local PostgreSQL server.");

  const schema = "fpct_rate_limit_test_" + randomUUID().replaceAll("-", "").slice(0, 16);
  const adminPool = new Pool({ connectionString: migrationUrl, max: 1, connectionTimeoutMillis: 3000 });
  let projectAuth: typeof import("../src/lib/auth/index.js") | undefined;
  let secondPool: Pool | undefined;
  let schemaCreated = false;

  function authRequest(ip: string) {
    return new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": ip,
      },
      body: JSON.stringify({ email: "rate-limit-test@example.invalid", password: "not-a-real-password" }),
    });
  }

  try {
    const migrationSql = await readFile("database/migrations/0051_shared_auth_rate_limits.sql", "utf8");
    const protectionSql = await readFile("database/migrations/0052_protect_shared_auth_rate_limits.sql", "utf8");
    assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS public\."rateLimit"/);
    assert.match(migrationSql, /key text NOT NULL UNIQUE/);
    assert.match(migrationSql, /"lastRequest" bigint/);
    assert.match(protectionSql, /ENABLE ROW LEVEL SECURITY/);
    assert.match(protectionSql, /REVOKE ALL ON TABLE public\."rateLimit" FROM PUBLIC/);

    await adminPool.query('CREATE SCHEMA "' + schema + '"');
    schemaCreated = true;
    const scopedMigrationSql = migrationSql.replaceAll("public.", '"' + schema + '".');
    const scopedProtectionSql = protectionSql.replaceAll("public.", '"' + schema + '".');
    await adminPool.query(scopedMigrationSql);
    await adminPool.query(scopedProtectionSql);
    await adminPool.query('GRANT USAGE ON SCHEMA "' + schema + '" TO fpct_local_app');

    const rls = await adminPool.query<{ relrowsecurity: boolean }>(
      'SELECT relrowsecurity FROM pg_class WHERE oid=$1::regclass',
      ['"' + schema + '"."rateLimit"'],
    );
    assert.equal(rls.rows[0]?.relrowsecurity, true, "Better Auth rate-limit table must have RLS enabled.");
    const policies = await adminPool.query<{ policyname: string }>(
      "SELECT policyname FROM pg_policies WHERE schemaname=$1 AND tablename=$2",
      [schema, "rateLimit"],
    );
    assert.ok(policies.rows.some((row) => row.policyname === "rate_limit_fpct_local_app"), "Local runtime role must have an explicit RLS policy.");
    const grants = await adminPool.query<{ grantee: string }>(
      "SELECT grantee FROM information_schema.role_table_grants WHERE table_schema=$1 AND table_name=$2",
      [schema, "rateLimit"],
    );
    assert.ok(grants.rows.some((row) => row.grantee === "fpct_local_app"), "Local runtime role must retain table DML grants.");
    for (const deniedRole of ["anon", "authenticated", "service_role"]) {
      assert.equal(grants.rows.some((row) => row.grantee === deniedRole), false, deniedRole + " must not have direct rate-limit table grants.");
    }

    const scopedRuntimeUrl = new URL(runtimeUrl);
    scopedRuntimeUrl.searchParams.set("options", "-csearch_path=" + schema + ",public");
    process.env.DATABASE_URL = scopedRuntimeUrl.toString();
    process.env.BETTER_AUTH_URL = "http://localhost:3000";
    process.env.FPCT_AUTH_RATE_LIMIT_STORAGE = "database";

    // Import after setting the isolated schema search_path so the actual project
    // Better Auth instance uses the temporary table, not the local auth schema.
    projectAuth = await import("../src/lib/auth/index.js");
    secondPool = new Pool({ connectionString: scopedRuntimeUrl.toString(), max: 2, connectionTimeoutMillis: 3000 });
    const secondAuth = betterAuth({
      appName: "FPCT rate-limit integration test instance 2",
      baseURL: "http://localhost:3000",
      secret,
      database: secondPool,
      trustedOrigins: ["http://localhost:3000"],
      emailAndPassword: { enabled: true },
      rateLimit: { enabled: true, storage: "database", modelName: "rateLimit", window: 60, max: 10 },
    });

    let blocked = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await projectAuth.auth.handler(authRequest("203.0.113.77"));
      if (response.status === 429) {
        blocked = true;
        break;
      }
      assert.ok(response.status < 500, "Unexpected server error during invalid-credential probe: " + response.status);
    }
    assert.ok(blocked, "Project auth instance did not enforce the configured rate limit.");

    const sharedResponse = await secondAuth.handler(authRequest("203.0.113.77"));
    assert.equal(sharedResponse.status, 429, "A second independent auth instance must observe the first instance's blocked counter.");

    const independentResponse = await secondAuth.handler(authRequest("203.0.113.78"));
    assert.notEqual(independentResponse.status, 429, "A separate client IP must have an independent counter.");
    assert.ok(independentResponse.status < 500, "Unexpected server error for independent client IP.");

    const counters = await adminPool.query<{ rows: string; maximum: number }>(
      'SELECT count(*)::text AS rows, max(count)::int AS maximum FROM "' + schema + '"."rateLimit"',
    );
    assert.ok(Number(counters.rows[0]?.rows ?? 0) >= 2, "Expected independent persisted rate-limit keys.");
    assert.ok(Number(counters.rows[0]?.maximum ?? 0) >= 2, "Expected a persisted request counter greater than one.");

    console.log("PASS: isolated PostgreSQL rate-limit schema has RLS and an explicit local-runtime policy");
    console.log("PASS: project Better Auth instance persisted counters in PostgreSQL");
    console.log("PASS: second independent Better Auth instance observed the same blocked IP");
    console.log("PASS: separate client IP received an independent counter");
  } finally {
    if (secondPool) await secondPool.end();
    if (projectAuth) await projectAuth.databasePool.end();
    if (schemaCreated) await adminPool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    await adminPool.end();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
