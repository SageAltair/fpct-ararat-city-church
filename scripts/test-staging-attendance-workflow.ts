import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Pool } from "pg";
import dotenv from "dotenv";
dotenv.config({ path: ".env.staging.local", override: true });
const baseURL = "http://localhost:3001";
const token = randomBytes(6).toString("hex").toUpperCase();
const email = `fpct.qa.attendance.${Date.now()}@example.invalid`;
let server: ChildProcess | undefined;
let adminCookie = "";
let database: Pool | undefined;
let memberId = "";
let sessionId = "";
function cookieFrom(response: Response) {
  const values = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
  return values.flatMap(value => value.split(/,(?=[^;]+=)/)).map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
}
async function request(method: string, pathname: string, body?: unknown) {
  return fetch(baseURL + pathname, { method, headers: { origin: baseURL, ...(adminCookie ? { cookie: adminCookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), redirect: "manual", signal: AbortSignal.timeout(60000) });
}
async function main() {
  const dbUrl = new URL(process.env.DATABASE_URL ?? "");
  assert.match(dbUrl.hostname, /\.pooler\.supabase\.com$/i, "Staging pooler required");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Approved staging project required");
  const adminPassword = process.env.FPCT_STAGING_ADMIN_PASSWORD;
  assert.ok(adminPassword && adminPassword.length >= 12, "Secure staging admin password required");
  process.env.BETTER_AUTH_URL = baseURL;
  process.env.NEXT_DIST_DIR = ".next-staging-attendance-qa";
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", "3001"], { cwd: process.cwd(), env: { ...process.env, BETTER_AUTH_URL: baseURL, NEXT_DIST_DIR: ".next-staging-attendance-qa" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  server.stdout?.on("data", chunk => process.stdout.write("[staging-next] " + chunk.toString()));
  server.stderr?.on("data", chunk => process.stderr.write("[staging-next] " + chunk.toString()));
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline && server.exitCode === null) { try { if ((await fetch(baseURL + "/login", { signal: AbortSignal.timeout(3000) })).status < 500) break; } catch {} await new Promise(resolve => setTimeout(resolve, 1000)); }
  assert.equal(server.exitCode, null, "Staging server exited unexpectedly");
  assert.ok((await fetch(baseURL + "/login")).status < 500, "Staging server ready");
  console.log("PASS isolated staging server ready");
  const adminEmail = process.env.FPCT_STAGING_ADMIN_EMAIL ?? "";
  assert.ok(adminEmail.includes("@"), "FPCT_STAGING_ADMIN_EMAIL is required");
  const signIn = await fetch(baseURL + "/api/auth/sign-in/email", { method: "POST", headers: { origin: baseURL, "content-type": "application/json" }, body: JSON.stringify({ email: adminEmail, password: adminPassword }) });
  assert.equal(signIn.status, 200, "Super-admin sign-in"); adminCookie = cookieFrom(signIn); assert.ok(adminCookie.includes("better-auth.session_token="), "Admin session cookie");
  const session = await (await request("GET", "/api/auth/get-session")).json() as { user?: { id?: string; role?: string } };
  const adminId = session.user?.id ?? ""; assert.ok(adminId && session.user?.role === "super_admin", "Verified super-admin session");
  const parsed = new URL(process.env.DATABASE_URL!); parsed.searchParams.delete("sslmode"); parsed.searchParams.delete("sslrootcert");
  database = new Pool({ connectionString: parsed.toString(), max: 1, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000, ssl: { ca: readFileSync(process.env.DATABASE_SSL_CA!, "utf8"), rejectUnauthorized: true } });
  const member = await database.query<{id:string}>("INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,'Attendance','QA',$2,'Singida','sw','active','unknown',$3,$3) RETURNING id", [`ACC-QA-ATT-${token}`, email, adminId]); memberId = member.rows[0].id;
  console.log("PASS isolated synthetic member created");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const createdResponse = await request("POST", "/api/attendance", { title: `QA Attendance ${token}`, sessionType: "other", sessionDate: today, venue: "Staging QA only", notes: "Temporary automated workflow test" });
  const created = await createdResponse.json() as { session?: { id?: string; status?: string } };
  assert.equal(createdResponse.status, 201, "Create attendance session: " + JSON.stringify(created)); sessionId = created.session?.id ?? ""; assert.ok(sessionId && created.session?.status === "open", "Created session is open");
  console.log("PASS attendance session creation persists and returns open session");
  const checkin = await request("POST", `/api/attendance/${sessionId}/records`, { memberId });
  const checkinBody = await checkin.json() as { record?: { id?: string } };
  assert.equal(checkin.status, 201, "Member check-in: " + JSON.stringify(checkinBody)); assert.ok(checkinBody.record?.id, "Check-in record id");
  console.log("PASS member check-in recorded");
  const duplicate = await request("POST", `/api/attendance/${sessionId}/records`, { memberId });
  assert.equal(duplicate.status, 409, "Duplicate member check-in rejected: " + await duplicate.clone().text());
  console.log("PASS duplicate member check-in rejected with 409");
  const detailResponse = await request("GET", `/api/attendance/${sessionId}`);
  const detail = await detailResponse.json() as { session?: { attendance_count?: number }; records?: Array<{ member_id?: string }> };
  assert.equal(detailResponse.status, 200, "Attendance detail"); assert.equal(detail.session?.attendance_count, 1, "Persisted attendance count"); assert.ok(detail.records?.some(record => record.member_id === memberId), "Persisted member attendance record");
  console.log("PASS attendance detail confirms database-persisted check-in");
  const exportResponse = await request("GET", `/api/attendance/${sessionId}/export`);
  assert.equal(exportResponse.status, 200, "Attendance CSV export"); assert.match(exportResponse.headers.get("content-type") ?? "", /text\/csv/i, "CSV content type"); assert.match(await exportResponse.text(), /Attendance QA/, "CSV contains attendee");
  console.log("PASS attendance CSV export contains persisted record");
  const close = await request("PATCH", `/api/attendance/${sessionId}`);
  assert.equal(close.status, 200, "Close attendance session: " + await close.clone().text());
  const closedDetail = await (await request("GET", `/api/attendance/${sessionId}`)).json() as { session?: { status?: string } };
  assert.equal(closedDetail.session?.status, "closed", "Closed state persisted");
  console.log("PASS session closure persists");
  const afterClose = await request("POST", `/api/attendance/${sessionId}/records`, { attendeeName: "Late QA Guest" });
  assert.equal(afterClose.status, 409, "Closed session rejects further check-ins: " + await afterClose.clone().text());
  console.log("PASS closed session rejects further check-ins");
  const secondClose = await request("PATCH", `/api/attendance/${sessionId}`);
  assert.equal(secondClose.status, 409, "Repeated close rejected");
  console.log("PASS repeated session closure rejected");
}
main().catch(error => { console.error("FAIL staging attendance workflow QA:", error instanceof Error ? error.stack ?? error.message : "Unknown error"); process.exitCode = 1; })
.finally(async () => {
  if (database && sessionId) await database.query("DELETE FROM app.attendance_records WHERE session_id=$1", [sessionId]).catch(error => console.error("CLEANUP WARNING attendance records:", error instanceof Error ? error.message : "unknown"));
  if (database && sessionId) await database.query("DELETE FROM app.attendance_sessions WHERE id=$1", [sessionId]).catch(error => console.error("CLEANUP WARNING attendance session:", error instanceof Error ? error.message : "unknown"));
  if (database && memberId) await database.query("DELETE FROM app.members WHERE id=$1", [memberId]).catch(error => console.error("CLEANUP WARNING synthetic member:", error instanceof Error ? error.message : "unknown"));
  if (adminCookie) await request("POST", "/api/auth/sign-out", {}).catch(() => undefined);
  if (database) await database.end().catch(() => undefined);
  if (server && server.exitCode === null) { server.kill(); await new Promise<void>(resolve => { if (!server || server.exitCode !== null) return resolve(); server.once("exit", () => resolve()); setTimeout(resolve, 5000).unref(); }); }
  delete process.env.FPCT_STAGING_ADMIN_PASSWORD;
});
