import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.staging.local", override: true });
const baseURL = "http://localhost:3001";
const email = "fpct.qa.link." + Date.now() + "@example.com";
const password = "Qa!" + randomBytes(24).toString("base64url") + "9z";
let server: ChildProcess | undefined;
let database: Pool | undefined;
let adminCookie = "";
let memberCookie = "";
let userId = "";
let memberId = "";
let duplicateMemberId = "";

function cookieFrom(response: Response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") ?? ""];
  return values.flatMap(value => value.split(/,(?=[^;]+=)/))
    .map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
}
async function post(route: string, body: unknown, cookie = "") {
  return fetch(baseURL + route, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseURL, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
    redirect: "manual",
  });
}
async function signIn(address: string, secret: string) {
  const response = await post("/api/auth/sign-in/email", { email: address, password: secret });
  assert.equal(response.status, 200, address + " sign-in");
  const cookie = cookieFrom(response);
  assert.ok(cookie.includes("better-auth.session_token="), "session cookie returned");
  return cookie;
}

async function main() {
  const dbUrl = new URL(process.env.DATABASE_URL ?? "");
  assert.match(dbUrl.hostname, /\.pooler\.supabase\.com$/i, "Staging pooler required");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Staging Supabase project required");
  assert.ok((process.env.FPCT_STAGING_ADMIN_PASSWORD?.length ?? 0) >= 12, "Staging admin password required");
  process.env.BETTER_AUTH_URL = baseURL;
  process.env.NEXT_DIST_DIR = ".next-staging-member-link";
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", "3001"], {
    cwd: process.cwd(),
    env: { ...process.env, BETTER_AUTH_URL: baseURL, NEXT_DIST_DIR: ".next-staging-member-link" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stdout?.on("data", chunk => process.stdout.write("[staging-next] " + chunk.toString()));
  server.stderr?.on("data", chunk => process.stderr.write("[staging-next] " + chunk.toString()));
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline && server.exitCode === null) {
    try {
      const response = await fetch(baseURL + "/login", { signal: AbortSignal.timeout(3000) });
      if (response.status < 500) break;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.equal(server.exitCode, null, "Staging Next server remains running");
  const health = await fetch(baseURL + "/login");
  assert.ok(health.status < 500, "Staging login route is ready");

  const parsed = new URL(process.env.DATABASE_URL!);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("sslrootcert");
  database = new Pool({
    connectionString: parsed.toString(),
    max: 2,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 10000,
    ssl: { ca: readFileSync(process.env.DATABASE_SSL_CA!, "utf8"), rejectUnauthorized: true },
  });

  adminCookie = await signIn("mwaigos123@gmail.com", process.env.FPCT_STAGING_ADMIN_PASSWORD!);
  const created = await post("/api/auth/admin/create-user", {
    email, name: "FPCT QA Link Synthetic Member", password, role: "member", data: { emailVerified: true },
  }, adminCookie);
  const createdBody = await created.json() as { user?: { id?: string; role?: string } };
  assert.equal(created.status, 200, "Create synthetic verified account");
  userId = createdBody.user?.id ?? "";
  assert.ok(userId, "Synthetic account id returned");
  assert.equal(createdBody.user?.role, "member", "Synthetic account has member role");

  const adminSessionResponse = await fetch(baseURL + "/api/auth/get-session", { headers: { cookie: adminCookie } });
  const adminSession = await adminSessionResponse.json() as { user?: { id?: string } };
  assert.ok(adminSession.user?.id, "Admin session identity available");

  const inserted = await database.query<{ id: string }>(
    "INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,'Singida','sw','active','unknown',$5,$5) RETURNING id",
    ["ACC-QAL-" + Date.now(), "QA Synthetic", "Link Member", email, adminSession.user.id],
  );
  memberId = inserted.rows[0].id;

  const linkResponse = await post("/api/members/" + memberId + "/link-account", {}, adminCookie);
  const linkBody = await linkResponse.json() as { success?: boolean; error?: string };
  assert.equal(linkResponse.status, 200, "Verified account linking endpoint: " + JSON.stringify(linkBody));
  const linked = await database.query<{ auth_user_id: string | null; role: string }>(
    'SELECT m.auth_user_id,u.role FROM app.members m JOIN public."user" u ON u.id=m.auth_user_id WHERE m.id=$1',
    [memberId],
  );
  assert.equal(linked.rows[0]?.auth_user_id, userId, "Member record linked to verified account");
  assert.equal(linked.rows[0]?.role, "member", "Linked account remains least-privileged");
  const audit = await database.query(
    "SELECT 1 FROM app.audit_log WHERE action='member.account_linked' AND resource_id=$1 LIMIT 1",
    [memberId],
  );
  assert.equal(audit.rowCount, 1, "Account-link audit event persisted");
  console.log("PASS staging verified-account link, least-privilege role, and audit event");

  memberCookie = await signIn(email, password);
  const memberSessionResponse = await fetch(baseURL + "/api/auth/get-session", { headers: { cookie: memberCookie, origin: baseURL } });
  const memberSession = await memberSessionResponse.json() as { user?: { id?: string; role?: string; emailVerified?: boolean } };
  assert.equal(memberSession.user?.id, userId, "Linked member can sign in");
  assert.equal(memberSession.user?.role, "member", "First-login session role");
  console.log("PASS staging linked member first login and authenticated session");

  const duplicate = await database.query<{ id: string }>(
    "INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,'Singida','sw','active','unknown',$5,$5) RETURNING id",
    ["ACC-QAD-" + Date.now(), "QA Duplicate", "Link Member", email, adminSession.user.id],
  );
  duplicateMemberId = duplicate.rows[0].id;
  const duplicateResponse = await post("/api/members/" + duplicateMemberId + "/link-account", {}, adminCookie);
  assert.equal(duplicateResponse.status, 409, "Already-linked account cannot be attached to another member");
  console.log("PASS staging duplicate account-to-member link rejected");

  const inactive = await database.query<{ id: string }>(
    "INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,'Singida','sw','inactive','unknown',$5,$5) RETURNING id",
    ["ACC-QAI-" + Date.now(), "QA Inactive", "Link Member", "inactive." + email, adminSession.user.id],
  );
  const inactiveResponse = await post("/api/members/" + inactive.rows[0].id + "/link-account", {}, adminCookie);
  assert.equal(inactiveResponse.status, 409, "Inactive member cannot be linked");
  await database.query("DELETE FROM app.members WHERE id=$1", [inactive.rows[0].id]);
  console.log("PASS staging inactive-member account linking rejected");
}

main().catch(error => {
  console.error("FAIL staging member-link integration:", error instanceof Error ? error.stack ?? error.message : "Unknown error");
  process.exitCode = 1;
}).finally(async () => {
  if (memberCookie) await post("/api/auth/sign-out", {}, memberCookie).catch(() => undefined);
  if (database) {
    const ids = [memberId, duplicateMemberId].filter(Boolean);
    if (ids.length) await database.query("DELETE FROM app.audit_log WHERE resource='member' AND resource_id = ANY($1::uuid[])", [ids]).catch(() => undefined);
    if (ids.length) await database.query("DELETE FROM app.members WHERE id = ANY($1::uuid[])", [ids]).catch(error => console.error("CLEANUP WARNING member rows:", error instanceof Error ? error.message : "unknown"));
    if (userId) await database.query('DELETE FROM public."user" WHERE id=$1', [userId]).catch(error => console.error("CLEANUP WARNING account:", error instanceof Error ? error.message : "unknown"));
    await database.end().catch(() => undefined);
  }
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise<void>(resolve => {
      if (!server || server.exitCode !== null) return resolve();
      server.once("exit", () => resolve());
      setTimeout(resolve, 5000).unref();
    });
  }
  delete process.env.FPCT_STAGING_ADMIN_PASSWORD;
});
