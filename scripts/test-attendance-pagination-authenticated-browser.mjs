import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: ".env.local", quiet: true });
const localHosts = new Set(["127.0.0.1", "::1", "localhost"]);
for (const [label, raw, role] of [
  ["app", process.env.DATABASE_URL, "fpct_local_app"],
  ["migration", process.env.DATABASE_MIGRATION_URL, "fpct_local_migrator"],
]) {
  if (!raw) throw new Error(`${label} database URL is missing.`);
  const url = new URL(raw);
  if (!localHosts.has(url.hostname) || url.pathname !== "/fpct_ararat_city_church_local" || decodeURIComponent(url.username) !== role) {
    throw new Error(`Refusing attendance browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-ATTENDANCE-BROWSER-${suffix}`;
const createdUsers = [];
const sessionIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-attendance-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({ name: "Temporary attendance browser QA admin", email, emailVerified: true, role: "super_admin" });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["super_admin", user.id]);
  await context.internalAdapter.createAccount({ accountId: user.id, providerId: "credential", userId: user.id, password: await context.password.hash(password) });
  return { email, password };
}
async function signIn(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseUrl }, body: JSON.stringify({ email, password }) });
  assert.equal(response.status, 200, `Better Auth sign-in failed: HTTP ${response.status}`);
  const cookie = response.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(cookie, "Better Auth did not issue the expected local session cookie.");
  const pair = cookie.split(";", 1)[0];
  const session = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie: pair, origin: baseUrl } });
  assert.equal(session.status, 200);
  assert.equal((await session.json())?.user?.role, "super_admin");
  return pair;
}
function cdpSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++cdpSequence;
    cdpPending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function cdpEvaluate(expression) {
  const result = await cdpSend("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails || result.result?.subtype === "error") throw new Error(result.result?.description ?? "Browser evaluation failed.");
  return result.result?.value;
}
async function setCookie(pair) {
  const result = await cdpSend("Network.setCookie", { name: "better-auth.session_token", value: pair.slice("better-auth.session_token=".length), url: baseUrl, httpOnly: true, secure: false, sameSite: "Lax" });
  assert.ok(result.success, "Could not set temporary local QA browser session cookie.");
}
async function waitForPage(page) {
  let state = { path: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
    if (state.path === "/admin/attendance" && state.body.includes(prefix) &&
        state.body.includes(page === 1 ? "Ukurasa 1 kati ya 2" : "Ukurasa 2 kati ya 2")) return state;
  }
  throw new Error(`Attendance page ${page} did not render; current path ${state.path}; ${state.body.slice(-1000)}`);
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });
  const stale = await appPool.query(`SELECT count(*)::int AS total FROM app.attendance_sessions WHERE status='open' AND session_date + COALESCE(end_time,TIME '23:59:59') + CASE WHEN end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END < (now() AT TIME ZONE 'Africa/Dar_es_Salaam')`);
  assert.equal(stale.rows[0].total, 0, "Refusing to run if pagination would auto-close a pre-existing local session.");

  const admin = await createAdmin();
  for (let index = 0; index < 30; index += 1) {
    const createdAt = new Date(Date.UTC(2999, 0, 1 + index, 12, 0, 0)).toISOString();
    const inserted = await cleanupPool.query(
      `INSERT INTO app.attendance_sessions(session_number,title,session_type,session_date,venue,status,created_at)
       VALUES($1,$2,'sunday_service',$3::date,'Local browser pagination fixture','closed',$4::timestamptz) RETURNING id`,
      [`${prefix}-${String(index).padStart(3,"0")}`, `${prefix} ${String(index).padStart(3,"0")}`, new Date(Date.UTC(2999,0,1+index)).toISOString().slice(0,10), createdAt],
    );
    sessionIds.push(inserted.rows[0].id);
  }

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/attendance"), { method: "PUT" });
  assert.equal(targetResponse.status, 200, "Local Chrome DevTools endpoint is unavailable.");
  const target = await targetResponse.json();
  browserTargetId = target.id;
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (!message.id || !cdpPending.has(message.id)) return;
    const pending = cdpPending.get(message.id);
    cdpPending.delete(message.id);
    if (message.error) pending.reject(new Error(message.error.message));
    else pending.resolve(message.result);
  };
  await cdpSend("Page.enable");
  await cdpSend("Runtime.enable");
  await cdpSend("Network.enable");
  await setCookie(cookie);
  const url = baseUrl + "/admin/attendance?q=" + encodeURIComponent(prefix);
  await cdpSend("Page.navigate", { url });
  await waitForPage(1);
  const firstRows = await cdpEvaluate("Array.from(document.querySelectorAll('tbody tr')).map(row=>row.innerText.trim())");
  assert.equal(firstRows.length, 25, "Attendance page one must render 25 sessions.");
  assert.ok(firstRows.every(row => row.includes(prefix)), "Attendance page one must preserve the search filter.");
  const nextHref = await cdpEvaluate(`document.querySelector('nav[aria-label="Attendance pages"] a[rel="next"]')?.href ?? null`);
  assert.ok(nextHref, "Attendance Next link must be available.");
  const nextUrl = new URL(nextHref);
  assert.equal(nextUrl.searchParams.get("q"), prefix, "Attendance Next must preserve search.");
  assert.equal(nextUrl.searchParams.get("page"), "2");
  await cdpSend("Page.navigate", { url: nextHref });
  await waitForPage(2);
  const secondRows = await cdpEvaluate("Array.from(document.querySelectorAll('tbody tr')).map(row=>row.innerText.trim())");
  assert.equal(secondRows.length, 5, "Attendance page two must render the remaining five sessions.");
  assert.ok(secondRows.every(row => row.includes(prefix)), "Attendance page two must preserve search.");
  assert.ok(secondRows.every(row => !firstRows.includes(row)), "Attendance pages must not overlap.");
  console.log("ATTENDANCE_AUTHENTICATED_BROWSER_PASS: super-admin sign-in, 30 matching sessions, 25+5 traversal, search-preserving navigation, no overlap");
} catch (error) {
  console.error("ATTENDANCE_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (sessionIds.length) {
    try {
      await cleanupPool.query("DELETE FROM app.attendance_records WHERE session_id=ANY($1::uuid[])", [sessionIds]);
      await cleanupPool.query("DELETE FROM app.attendance_sessions WHERE id=ANY($1::uuid[])", [sessionIds]);
    } catch (error) { cleanupFailures.push("attendance fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.attendance_sessions WHERE id=ANY($2::uuid[]))::int AS sessions',
      [createdUsers, sessionIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("ATTENDANCE_BROWSER_QA_CLEANUP_PASS: temporary account and 30 sessions removed and verified absent");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("ATTENDANCE_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
