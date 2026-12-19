import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.staging.local", override: true });
const baseURL = "http://localhost:3001";
const email = "fpct.qa.api." + Date.now() + "@example.com";
const password = "Qa!" + randomBytes(24).toString("base64url") + "9z";
let server: ChildProcess | undefined;
let adminCookie = "";
let memberCookie = "";
let userId = "";
let memberId = "";
let otherMemberId = "";
let database: Pool | undefined;
function cookieFrom(response: Response) {
  const headers = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
  return headers.flatMap(value => value.split(/,(?=[^;]+=)/)).map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
}
async function request(method: string, pathname: string, cookie = "", body?: unknown) {
  return fetch(baseURL + pathname, { method, headers: { origin: baseURL, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), redirect: "manual", signal: AbortSignal.timeout(60000) });
}
async function signIn(address: string, secret: string) {
  const response = await request("POST", "/api/auth/sign-in/email", "", { email: address, password: secret });
  assert.equal(response.status, 200, address + " sign-in");
  const cookie = cookieFrom(response);
  assert.ok(cookie.includes("better-auth.session_token="), address + " session cookie");
  return cookie;
}
async function main() {
  const dbUrl = new URL(process.env.DATABASE_URL ?? "");
  assert.match(dbUrl.hostname, /\.pooler\.supabase\.com$/i, "Staging pooler required");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Approved staging project required");
  const adminPassword = process.env.FPCT_STAGING_ADMIN_PASSWORD;
  assert.ok(adminPassword && adminPassword.length >= 12, "Secure staging admin password required");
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
  assert.ok((await fetch(baseURL + "/login")).status < 500, "Staging server ready");
  console.log("PASS isolated staging server ready");

  adminCookie = await signIn("mwaigos123@gmail.com", adminPassword);
  const adminSession = await (await request("GET", "/api/auth/get-session", adminCookie)).json() as { user?: { id?: string; role?: string } };
  const adminId = adminSession.user?.id ?? "";
  assert.ok(adminId && adminSession.user?.role === "super_admin", "Verified super-admin session");
  const create = await request("POST", "/api/auth/admin/create-user", adminCookie, { email, name: "FPCT QA API Member", password, role: "member", data: { emailVerified: true } });
  const created = await create.json() as { user?: { id?: string; role?: string } };
  assert.equal(create.status, 200, "Temporary member account creation: " + JSON.stringify(created));
  userId = created.user?.id ?? "";
  assert.ok(userId && created.user?.role === "member", "Temporary member role");
  const parsed = new URL(process.env.DATABASE_URL!);
  parsed.searchParams.delete("sslmode"); parsed.searchParams.delete("sslrootcert");
  database = new Pool({ connectionString: parsed.toString(), max: 1, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000, ssl: { ca: readFileSync(process.env.DATABASE_SSL_CA!, "utf8"), rejectUnauthorized: true } });
  const inserted = await database.query<{id:string}>(
    "INSERT INTO app.members (member_number,auth_user_id,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,'Singida','sw','active','unknown',$6,$6) RETURNING id",
    ["ACC-QA-API-" + Date.now(), userId, "QA API", "Member", email, adminId],
  );
  memberId = inserted.rows[0].id;
  const other = await database.query<{id:string}>(
    "INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,$2,$3,$4,'Singida','sw','active','unknown',$5,$5) RETURNING id",
    ["ACC-QA-OTHER-" + Date.now(), "Other", "Synthetic", "fpct.qa.other." + Date.now() + "@example.com", adminId],
  );
  otherMemberId = other.rows[0].id;
  console.log("PASS two isolated synthetic member records created for cross-record authorization checks");

  memberCookie = await signIn(email, password);
  const checks: Array<[string,string,number,unknown?]> = [
    ["GET", "/api/members", 403],
    ["POST", "/api/members", 403, { first_name: "Forbidden", last_name: "Create", email: "blocked@example.com" }],
    ["GET", "/api/members/" + otherMemberId, 403],
    ["PATCH", "/api/members/" + otherMemberId, 403, { first_name: "Tampered", last_name: "Record", email: "tampered@example.com" }],
    ["DELETE", "/api/members/" + otherMemberId, 403],
    ["PATCH", "/api/members/" + memberId, 403, { first_name: "Tampered", last_name: "Self", email }],
  ];
  for (const [method, route, expected, body] of checks) {
    const response = await request(method, route, memberCookie, body);
    assert.equal(response.status, expected, method + " " + route + " must be denied, got " + response.status + ": " + await response.clone().text());
    console.log("PASS member API denial " + method + " " + route + " -> " + response.status);
  }

  const own = await request("GET", "/api/members/me", memberCookie);
  assert.equal(own.status, 200, "Member self-profile API");
  const ownBody = await own.json() as { member?: { id?: string; email?: string; first_name?: string; last_name?: string } };
  assert.equal(ownBody.member?.id, memberId, "Self-profile returns own row only");
  assert.equal(ownBody.member?.email, email, "Self-profile email ownership");
  console.log("PASS member self-profile returns own linked row");

  const escalated = await request("PATCH", "/api/members/me", memberCookie, { first_name: "Privilege", role: "super_admin", membership_status: "transferred", auth_user_id: adminId });
  assert.equal(escalated.status, 422, "Self-profile rejects protected-field escalation");
  const afterEscalation = await database.query<{first_name:string;membership_status:string;auth_user_id:string}>("SELECT first_name,membership_status,auth_user_id FROM app.members WHERE id=$1", [memberId]);
  assert.equal(afterEscalation.rows[0]?.first_name, "QA API", "Escalation did not alter name");
  assert.equal(afterEscalation.rows[0]?.membership_status, "active", "Escalation did not alter membership status");
  assert.equal(afterEscalation.rows[0]?.auth_user_id, userId, "Escalation did not relink account");
  console.log("PASS self-profile field allowlist blocks role, identity, and membership-status escalation without DB changes");

  for (const [method, route] of [["GET", "/api/members"], ["GET", "/api/members/" + otherMemberId]] as const) {
    const response = await request(method, route, adminCookie);
    assert.equal(response.status, 200, "Super-admin API access " + route);
    console.log("PASS super-admin API access " + route);
  }
  const unauthenticated = await request("GET", "/api/members");
  assert.equal(unauthenticated.status, 401, "Unauthenticated member registry request");
  const unauthItem = await request("GET", "/api/members/" + otherMemberId);
  assert.equal(unauthItem.status, 401, "Unauthenticated member record request");
  console.log("PASS unauthenticated registry and record API requests return 401");
}
main().catch(error => { console.error("FAIL staging API/record authorization QA:", error instanceof Error ? error.stack ?? error.message : "Unknown error"); process.exitCode = 1; })
.finally(async () => {
  if (memberCookie) await request("POST", "/api/auth/sign-out", memberCookie, {}).catch(() => undefined);
  if (database && otherMemberId) await database.query("DELETE FROM app.members WHERE id=$1", [otherMemberId]).catch(error => console.error("CLEANUP WARNING other synthetic row:", error instanceof Error ? error.message : "unknown"));
  if (database && memberId) await database.query("DELETE FROM app.members WHERE id=$1 AND auth_user_id=$2", [memberId,userId]).catch(error => console.error("CLEANUP WARNING member row:", error instanceof Error ? error.message : "unknown"));
  if (adminCookie && userId) {
    const response = await request("POST", "/api/auth/admin/remove-user", adminCookie, { userId }).catch(() => undefined);
    if (!response || response.status !== 200) console.error("CLEANUP FAILED: temporary account removal requires manual review.");
    else console.log("PASS temporary synthetic account removed");
    await request("POST", "/api/auth/sign-out", adminCookie, {}).catch(() => undefined);
  }
  if (database) await database.end().catch(() => undefined);
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise<void>(resolve => { if (!server || server.exitCode !== null) return resolve(); server.once("exit", () => resolve()); setTimeout(resolve, 5000).unref(); });
  }
  delete process.env.FPCT_STAGING_ADMIN_PASSWORD;
});
