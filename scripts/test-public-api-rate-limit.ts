import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import { Pool } from "pg";
import { NextRequest } from "next/server";

async function main() {
  config({ path: ".env.local", override: true });
  const runtimeUrl = process.env.DATABASE_URL;
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  assert.ok(runtimeUrl && migrationUrl && secret, "Local database URLs and BETTER_AUTH_SECRET are required.");
  const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  assert.ok(localHosts.has(new URL(runtimeUrl).hostname) && localHosts.has(new URL(migrationUrl).hostname), "Refusing to run outside a local PostgreSQL server.");

  const env = process.env as Record<string, string | undefined>;
  const originalNodeEnv = env.NODE_ENV;
  env.NODE_ENV = "production";
  const { enforcePublicApiRateLimit } = await import("../src/lib/security/public-api-rate-limit");
  const schema = "fpct_public_limit_" + randomUUID().replaceAll("-", "").slice(0, 12);
  const adminPool = new Pool({ connectionString: migrationUrl, max: 1, connectionTimeoutMillis: 3000 });
  let schemaCreated = false;
  let runtimePool: Pool | undefined;
  try {
    const migration = await readFile("database/migrations/0042_public_api_rate_limits.sql", "utf8");
    assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.public_api_rate_limits/);
    await adminPool.query('CREATE SCHEMA "' + schema + '"');
    schemaCreated = true;
    await adminPool.query(migration.replaceAll("public.", '"' + schema + '".'));
    // Reapplying the migration in the isolated schema must be safe.
    await adminPool.query(migration.replaceAll("public.", '"' + schema + '".'));
    const rls = await adminPool.query(
      "SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname='public_api_rate_limits'",
      [schema],
    );
    assert.equal(rls.rows[0]?.relrowsecurity, true, "The shared counter table must have RLS enabled.");
    const roles = await adminPool.query<{ rolname: string }>("SELECT rolname FROM pg_roles WHERE rolname IN ('fpct_local_app','fpct_staging_runtime')");
    const policies = await adminPool.query<{ policyname: string }>("SELECT policyname FROM pg_policies WHERE schemaname=$1 AND tablename='public_api_rate_limits'", [schema]);
    const policyNames = new Set(policies.rows.map((row) => row.policyname));
    for (const { rolname } of roles.rows) {
      assert.ok(policyNames.has(rolname === "fpct_local_app" ? "public_api_rate_limits_local_app" : "public_api_rate_limits_staging_runtime"), "Each existing runtime role must have an explicit RLS policy.");
    }


    const scopedUrl = new URL(runtimeUrl);
    scopedUrl.searchParams.set("options", "-csearch_path=" + schema + ",public");
    runtimePool = new Pool({ connectionString: scopedUrl.toString(), max: 12, connectionTimeoutMillis: 3000 });
    const identity = await runtimePool.query<{ current_user: string }>("SELECT current_user");
    const role = '"' + identity.rows[0].current_user.replaceAll('"', '""') + '"';
    await adminPool.query('GRANT USAGE ON SCHEMA "' + schema + '" TO ' + role);
    await adminPool.query('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "' + schema + '".public_api_rate_limits TO ' + role);

    const request = (ip: string) => new NextRequest("https://fpct.example/api/public/events/abc/registrations", {
      method: "POST", headers: { "x-vercel-forwarded-for": ip, "content-type": "application/json" }, body: "{}",
    });
    const opts = { scope: "event-registration-ip", identifier: "event-a", maxRequests: 5, windowSeconds: 60 };

    const concurrent = await Promise.all(Array.from({ length: 20 }, () => enforcePublicApiRateLimit(request("203.0.113.21"), opts, runtimePool!)));
    assert.equal(concurrent.filter((response) => response === null).length, 5, "Exactly five concurrent requests should be allowed.");
    const blocked = concurrent.find((response) => response?.status === 429);
    assert.ok(blocked, "Requests above the shared limit must receive HTTP 429.");
    assert.ok(Number(blocked.headers.get("retry-after")) >= 1, "429 must include Retry-After.");

    const sameIpSecondInstance = await enforcePublicApiRateLimit(request("203.0.113.21"), opts, runtimePool);
    assert.equal(sameIpSecondInstance?.status, 429, "A second caller must observe the same persisted counter.");
    const independentIp = await enforcePublicApiRateLimit(request("203.0.113.22"), opts, runtimePool);
    assert.equal(independentIp, null, "A different IP must have an independent counter.");
    const independentEvent = await enforcePublicApiRateLimit(request("203.0.113.21"), { ...opts, identifier: "event-b" }, runtimePool);
    assert.equal(independentEvent, null, "A different event must have an independent counter.");

    const contactOptions = { scope: "contact-global", identifier: "event-a:person@example.org", maxRequests: 1, windowSeconds: 3600, bindToIp: false };
    assert.equal(await enforcePublicApiRateLimit(request("203.0.113.31"), contactOptions, runtimePool), null);
    assert.equal((await enforcePublicApiRateLimit(request("203.0.113.32"), contactOptions, runtimePool))?.status, 429, "Contact limits must persist across changing source IPs.");

    const resetOptions = { scope: "window-reset", identifier: "reset-me", maxRequests: 1, windowSeconds: 60 };
    const resetRequest = request("203.0.113.23");
    assert.equal(await enforcePublicApiRateLimit(resetRequest, resetOptions, runtimePool), null);
    const resetKey = createHmac("sha256", secret).update(["window-reset", "reset-me", "203.0.113.23"].join("\0")).digest("hex");
    await runtimePool.query("UPDATE public_api_rate_limits SET window_started_at=now()-interval '61 seconds' WHERE key=$1", [resetKey]);
    assert.equal(await enforcePublicApiRateLimit(resetRequest, resetOptions, runtimePool), null, "An expired fixed window must reset the counter.");

    const spoofedForwardedFor = new NextRequest("https://fpct.example/api", { method: "POST", headers: { "x-forwarded-for": "203.0.113.99" }, body: "{}" });
    assert.equal((await enforcePublicApiRateLimit(spoofedForwardedFor, opts, runtimePool))?.status, 503, "Untrusted x-forwarded-for must not be accepted in production.");
    const spoofedRealIp = new NextRequest("https://fpct.example/api", { method: "POST", headers: { "x-real-ip": "203.0.113.99" }, body: "{}" });
    assert.equal((await enforcePublicApiRateLimit(spoofedRealIp, opts, runtimePool))?.status, 503, "x-real-ip must not be trusted in production.");
    const missingIp = new NextRequest("https://fpct.example/api", { method: "POST", body: "{}" });
    assert.equal((await enforcePublicApiRateLimit(missingIp, opts, runtimePool))?.status, 503, "Missing trusted IP metadata must fail closed.");

    const unavailable = await enforcePublicApiRateLimit(request("203.0.113.24"), opts, {
      query: async () => { throw new Error("simulated database outage"); },
    } as never);
    assert.equal(unavailable?.status, 503, "Database outage must fail closed.");

    const rows = await adminPool.query('SELECT key, request_count FROM "' + schema + '".public_api_rate_limits');
    assert.ok(rows.rowCount && rows.rows.every((row) => /^[a-f0-9]{64}$/.test(row.key)), "Only HMAC digests should be persisted.");
    assert.ok(rows.rows.every((row) => row.request_count <= 6), "Counters must be capped at limit + 1.");
    console.log("PASS: concurrent shared PostgreSQL counter (5 allowed, 15 blocked)");
    console.log("PASS: event/IP isolation, global contact limit, fixed-window reset and Retry-After");
    console.log("PASS: spoofed/missing production IP metadata and database outage fail closed");
    console.log("PASS: only 64-character HMAC digests are stored; no raw IP/contact values");
  } finally {
    if (runtimePool) await runtimePool.end();
    if (schemaCreated) await adminPool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    await adminPool.end();
    const { databasePool } = await import("../src/lib/auth/index");
    await databasePool.end();
    if (originalNodeEnv !== undefined) Reflect.set(env, "NODE_ENV", originalNodeEnv);
    else Reflect.deleteProperty(env, "NODE_ENV");
  }
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
