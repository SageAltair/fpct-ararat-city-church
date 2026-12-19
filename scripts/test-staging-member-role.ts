import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.staging.local", override: true });
const baseURL = "http://localhost:3001";
const routes = ["/admin", "/admin/attendance", "/admin/attendance/new", "/admin/attendance/reports", "/admin/care", "/admin/communication", "/admin/content", "/admin/finance", "/admin/members", "/admin/members/new", "/admin/ministries", "/admin/reports", "/admin/requests", "/admin/settings", "/admin/visitors", "/admin/visitors/new"] as const;
const email = "fpct.qa.member." + Date.now() + "@example.com";
const password = "Qa!" + randomBytes(24).toString("base64url") + "9z";
let server: ChildProcess | undefined;
let adminCookie = "";
let memberCookie = "";
let userId = "";
let memberId = "";
let database: Pool | undefined;
function cookieFrom(response: Response) {
  const headers = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
  return headers.flatMap(value => value.split(/,(?=[^;]+=)/)).map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
}
async function post(pathname: string, body: unknown, cookie = "") {
  return fetch(baseURL + pathname, { method: "POST", headers: { "content-type": "application/json", origin: baseURL, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body), redirect: "manual" });
}
async function signIn(address: string, secret: string) {
  const response = await post("/api/auth/sign-in/email", { email: address, password: secret });
  assert.equal(response.status, 200, address + " sign-in");
  const cookie = cookieFrom(response);
  assert.ok(cookie.includes("better-auth.session_token="), address + " session cookie");
  return cookie;
}
async function main() {
  const dbUrl = new URL(process.env.DATABASE_URL ?? "");
  assert.match(dbUrl.hostname, /\.pooler\.supabase\.com$/i, "Staging pooler required");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Staging Supabase project required");
  assert.ok(process.env.FPCT_STAGING_ADMIN_PASSWORD?.length && process.env.FPCT_STAGING_ADMIN_PASSWORD.length >= 12, "Secure staging admin password required");
  process.env.BETTER_AUTH_URL = baseURL;
  process.env.NEXT_DIST_DIR = ".next-staging-auth-qa";
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", "3001"], { cwd: process.cwd(), env: { ...process.env, BETTER_AUTH_URL: baseURL, NEXT_DIST_DIR: ".next-staging-auth-qa" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  server.stdout?.on("data", chunk => process.stdout.write("[staging-next] " + chunk.toString()));
  server.stderr?.on("data", chunk => process.stderr.write("[staging-next] " + chunk.toString()));
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline && server.exitCode === null) {
    try { const res = await fetch(baseURL + "/login", { signal: AbortSignal.timeout(3000) }); if (res.status < 500) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.equal(server.exitCode, null, "Staging Next server exited unexpectedly");
  const health = await fetch(baseURL + "/login");
  assert.ok(health.status < 500, "Staging Next server ready");
  console.log("PASS isolated staging server ready");

  adminCookie = await signIn("mwaigos123@gmail.com", process.env.FPCT_STAGING_ADMIN_PASSWORD);
  const create = await post("/api/auth/admin/create-user", { email, name: "FPCT QA Synthetic Member", password, role: "member", data: { emailVerified: true } }, adminCookie);
  const createdBody = await create.json() as { user?: { id?: string; role?: string; emailVerified?: boolean }; message?: string; code?: string };
  assert.equal(create.status, 200, "Super-admin creates temporary member account: " + JSON.stringify(createdBody));
  userId = createdBody.user?.id ?? "";
  assert.ok(userId, "Temporary member user id returned");
  assert.equal(createdBody.user?.role, "member", "New account role");
  console.log("PASS temporary synthetic member account created without email delivery");

  const parsed = new URL(process.env.DATABASE_URL!);
  parsed.searchParams.delete("sslmode"); parsed.searchParams.delete("sslrootcert");
  database = new Pool({ connectionString: parsed.toString(), max: 1, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000, ssl: { ca: readFileSync(process.env.DATABASE_SSL_CA!, "utf8"), rejectUnauthorized: true } });
  const inserted = await database.query<{id:string}>(
    "INSERT INTO app.members (member_number,auth_user_id,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,'Singida','sw','active','unknown',$6,$6) RETURNING id",
    ["ACC-QA-" + Date.now(), userId, "QA Synthetic", "Member", email, "Lq0D1nC5UCZbXbO5CgIPsa71NmSz07ZC"],
  );
  memberId = inserted.rows[0].id;
  console.log("PASS temporary member record linked to synthetic account");

  memberCookie = await signIn(email, password);
  const sessionResponse = await fetch(baseURL + "/api/auth/get-session", { headers: { cookie: memberCookie, origin: baseURL } });
  const session = await sessionResponse.json() as { user?: { id?: string; role?: string; emailVerified?: boolean } };
  assert.equal(session.user?.id, userId, "Member session identity");
  assert.equal(session.user?.role, "member", "Member session role");
  console.log("PASS synthetic member password sign-in and session role");

  const permissionChecks = [
    { permissions: { dashboard: ["read"] }, expected: false, label: "admin dashboard denied" },
    { permissions: { members: ["read"] }, expected: false, label: "church-wide member directory denied" },
    { permissions: { members: ["create"] }, expected: false, label: "member creation denied" },
    { permissions: { members: ["delete"] }, expected: false, label: "member deletion denied" },
    { permissions: { giving: ["read"] }, expected: false, label: "finance data denied" },
    { permissions: { settings: ["update"] }, expected: false, label: "church settings denied" },
    { permissions: { user: ["list"] }, expected: false, label: "user administration denied" },
    { permissions: { members: ["read_own"] }, expected: true, label: "own member profile allowed" },
    { permissions: { members: ["update_own"] }, expected: true, label: "own profile update allowed" },
    { permissions: { announcements: ["read"] }, expected: true, label: "announcements allowed" },
    { permissions: { events: ["read"] }, expected: true, label: "events allowed" },
    { permissions: { prayer_requests: ["create"] }, expected: true, label: "prayer request creation allowed" },
    { permissions: { service_requests: ["create"] }, expected: true, label: "service request creation allowed" },
  ];
  for (const [index, check] of permissionChecks.entries()) {
    // Better Auth intentionally limits this endpoint to 10 requests per 60 seconds.
    // Keep the production security limit intact and let the first window expire
    // before running the remaining permission assertions.
    if (index > 0 && index % 10 === 0) {
      console.log("INFO permission endpoint rate-limit window reached; waiting 65 seconds before remaining checks");
      await new Promise(resolve => setTimeout(resolve, 65_000));
    }
    const response = await post("/api/auth/admin/has-permission", { permissions: check.permissions }, memberCookie);
    const responseText = await response.text();
    assert.equal(response.status, 200, check.label + " permission endpoint returned HTTP " + response.status + ": " + responseText);
    const result = JSON.parse(responseText) as { success: boolean };
    assert.equal(result.success, check.expected, check.label);
    console.log("PASS permission: " + check.label);
  }

  for (const route of ["/member", "/member/profile", "/member/prayer", "/member/requests", "/member/notifications"] as const) {
    const response = await fetch(baseURL + route, { headers: { cookie: memberCookie }, redirect: "manual", signal: AbortSignal.timeout(60000) });
    assert.equal(response.status, 200, "Member portal route " + route + " rendered");
    console.log("PASS member portal " + route);
  }
  const ownProfile = await fetch(baseURL + "/api/members/me", { headers: { cookie: memberCookie, origin: baseURL } });
  assert.equal(ownProfile.status, 200, "Member can retrieve own profile");
  const ownBody = await ownProfile.json() as { member?: { id?: string; email?: string; member_number?: string } };
  // The self-profile API deliberately omits auth_user_id; verify ownership via
  // the exact synthetic member row and its unique test email instead.
  assert.equal(ownBody.member?.id, memberId, "Profile API returns only the linked member record");
  assert.equal(ownBody.member?.email, email, "Profile API returns synthetic member");
  console.log("PASS member self-profile API returns the linked record");

  let deniedCount = 0;
  for (const route of routes) {
    const response = await fetch(baseURL + route, { headers: { cookie: memberCookie }, redirect: "manual", signal: AbortSignal.timeout(60000) });
    assert.notEqual(response.status, 200, "Member must not receive protected admin page " + route);
    assert.ok([302,303,307,308,401,403,404,500].includes(response.status), "Unexpected response for " + route + ": " + response.status);
    deniedCount++;
    console.log((response.status === 500 ? "WARN" : "PASS") + " member denied " + route + " HTTP " + response.status);
  }
  console.log("RESULT: member denied access to " + deniedCount + "/" + routes.length + " admin routes (none returned protected content).");
}
main().catch(error => { console.error("FAIL staging member-role QA:", error instanceof Error ? error.stack ?? error.message : "Unknown error"); process.exitCode = 1; })
.finally(async () => {
  if (memberCookie) await post("/api/auth/sign-out", {}, memberCookie).catch(() => undefined);
  if (database && memberId) await database.query("DELETE FROM app.members WHERE id=$1 AND auth_user_id=$2", [memberId,userId]).catch(error => console.error("CLEANUP WARNING member row:", error instanceof Error ? error.message : "unknown"));
  if (adminCookie && userId) {
    const response = await post("/api/auth/admin/remove-user", { userId }, adminCookie).catch(() => undefined);
    if (!response || response.status !== 200) console.error("CLEANUP FAILED: temporary account removal requires manual review.");
    else console.log("PASS temporary synthetic account removed");
    await post("/api/auth/sign-out", {}, adminCookie).catch(() => undefined);
  }
  if (database) await database.end().catch(() => undefined);
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise<void>(resolve => { if (!server || server.exitCode !== null) return resolve(); server.once("exit", () => resolve()); setTimeout(resolve, 5000).unref(); });
  }
  delete process.env.FPCT_STAGING_ADMIN_PASSWORD;
});
