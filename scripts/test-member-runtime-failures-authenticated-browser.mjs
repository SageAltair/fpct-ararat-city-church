import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: ".env.local", quiet: true });
const localHosts = new Set(["127.0.0.1", "::1", "localhost"]);
for (const [label, raw, role] of [["app", process.env.DATABASE_URL, "fpct_local_app"], ["migration", process.env.DATABASE_MIGRATION_URL, "fpct_local_migrator"]]) {
  if (!raw) throw new Error(`${label} database URL is missing.`);
  const url = new URL(raw);
  if (!localHosts.has(url.hostname) || url.pathname !== "/fpct_ararat_city_church_local" || decodeURIComponent(url.username) !== role) throw new Error(`Refusing runtime QA: ${label} connection is not the approved local database role.`);
}
const baseUrl = "http://localhost:3000";
const cdp = "http://127.0.0.1:9222";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const authContext = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const userIds = [];
const memberIds = [];
let targetId;
let ws;
let sequence = 0;
const pending = new Map();
const failures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let failedRequests = 0;
const observedRequests = [];

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails || result.result?.subtype === "error") throw new Error(result.result?.description ?? result.exceptionDetails?.text ?? "Browser evaluation failed");
  return result.result?.value;
}
async function waitFor(expression, description) {
  for (let i = 0; i < 60; i += 1) {
    const value = await evaluate(expression);
    if (value) return value;
    await delay(200);
  }
  throw new Error(`Timed out waiting for ${description}`);
}
try {
  const identities = await Promise.all([
    appPool.query("SELECT current_database() AS db,current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db,current_user AS role"),
  ]);
  assert.deepEqual(identities[0].rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(identities[1].rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const email = `qa-runtime-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await authContext.internalAdapter.createUser({ name: "Temporary runtime failure QA member", email, emailVerified: true, role: "member" });
  userIds.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["member", user.id]);
  await authContext.internalAdapter.createAccount({ accountId: user.id, providerId: "credential", userId: user.id, password: await authContext.password.hash(password) });
  const member = await cleanupPool.query("INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status,preferred_locale) VALUES($1,$2,'QA Runtime','Failure','active','en') RETURNING id", [`QA-RUNTIME-${suffix}`, user.id]);
  memberIds.push(member.rows[0].id);

  const signIn = await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseUrl }, body: JSON.stringify({ email, password }) });
  assert.equal(signIn.status, 200, "Temporary member sign-in failed");
  const cookie = signIn.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(cookie, "Session cookie missing");
  const sessionCookie = cookie.split(";", 1)[0];
  const sessionCheck = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie: sessionCookie, origin: baseUrl } });
  assert.equal((await sessionCheck.json())?.user?.role, "member");

  const created = await fetch(`${cdp}/json/new?${encodeURIComponent(`${baseUrl}/member/profile`)}`, { method: "PUT" });
  assert.equal(created.status, 200, "Isolated local Chrome DevTools endpoint unavailable");
  const target = await created.json();
  targetId = target.id;
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === "Fetch.requestPaused") {
      const request = message.params.request;
      const url = new URL(request.url);
      observedRequests.push({ path: url.pathname, method: request.method });
      const shouldFail = (url.pathname === "/api/members/me/sessions" && request.method === "GET") ||
        (url.pathname === "/api/members/me" && request.method === "PATCH") ||
        (url.pathname === "/api/care/prayer" && request.method === "POST");
      if (shouldFail) {
        failedRequests += 1;
        ws.send(JSON.stringify({ id: ++sequence, method: "Fetch.failRequest", params: { requestId: message.params.requestId, errorReason: "Failed" } }));
      } else {
        ws.send(JSON.stringify({ id: ++sequence, method: "Fetch.continueRequest", params: { requestId: message.params.requestId } }));
      }
      return;
    }
    if (!message.id || !pending.has(message.id)) return;
    const entry = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(message.error.message)); else entry.resolve(message.result);
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Fetch.enable", { patterns: [
    { urlPattern: "*://*/api/members/me*", requestStage: "Request" },
    { urlPattern: "*://*/api/care/prayer*", requestStage: "Request" },
  ] });
  await send("Network.setCookie", { name: "better-auth.session_token", value: sessionCookie.slice("better-auth.session_token=".length), url: baseUrl, httpOnly: true, secure: false, sameSite: "Lax" });
  await send("Page.navigate", { url: `${baseUrl}/member/profile` });
  await waitFor("location.pathname === '/member/profile' && !!document.querySelector('form') && !!document.querySelector('input[name=preferred_name]')", "member profile to render");

  const sessionsFailure = await waitFor("Array.from(document.querySelectorAll('[role=alert]')).some(el=>/Could not load sessions|Imeshindikana kupakia vifaa/.test(el.innerText))", "account session-load error alert");
  assert.equal(sessionsFailure, true);
  console.log("RUNTIME_FAILURE_PASS: account-security session GET failure is rendered as role=alert");

  await evaluate("document.querySelector('form').requestSubmit()");
  const profileFailure = await waitFor("!!document.querySelector('form [role=alert]')", "member profile PATCH failure alert");
  assert.equal(profileFailure, true);
  console.log("RUNTIME_FAILURE_PASS: member profile PATCH network failure is rendered as role=alert");

  await send("Page.navigate", { url: `${baseUrl}/member/prayer` });
  await waitFor("location.pathname === '/member/prayer' && !!document.querySelector('form input[name=subject]')", "member prayer form to render");
  await delay(1200); // allow React hydration before interacting with the form
  await evaluate("document.querySelector('input[name=subject]').value='QA runtime failure'; document.querySelector('textarea[name=requestText]').value='This request is synthetic and must not be saved.'; document.querySelector('form button').click()");
  try { await waitFor("!!document.querySelector('form [role=alert]')", "member prayer POST failure alert"); } catch (error) { console.error("PRAYER_RUNTIME_DIAGNOSTICS:", JSON.stringify({ path: await evaluate("location.pathname"), body: await evaluate("document.body.innerText"), observedRequests, failedRequests })); throw error; }
  console.log("RUNTIME_FAILURE_PASS: member prayer POST network failure is rendered as role=alert");

  assert.equal(observedRequests.filter(request => request.path === "/api/members/me/sessions" && request.method === "GET").length >= 1, true, "Expected an intercepted session-list request");
  assert.equal(observedRequests.filter(request => request.path === "/api/members/me" && request.method === "PATCH").length, 1, "Expected exactly one intercepted profile update");
  assert.equal(observedRequests.filter(request => request.path === "/api/care/prayer" && request.method === "POST").length, 1, "Expected exactly one intercepted prayer submission");
  assert.equal(failedRequests, observedRequests.filter(request => (request.path === "/api/members/me/sessions" && request.method === "GET") || (request.path === "/api/members/me" && request.method === "PATCH") || (request.path === "/api/care/prayer" && request.method === "POST")).length, "Every targeted request must be aborted by the browser interceptor");
  console.log(JSON.stringify({ result: "MEMBER_RUNTIME_FAILURE_BROWSER_PASS", failedRequests, tested: ["account-security session GET", "member profile PATCH", "member prayer POST"], observedRequests, syntheticWritesPersisted: false }, null, 2));
} catch (error) {
  console.error("MEMBER_RUNTIME_FAILURE_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) { try { await send("Fetch.disable"); } catch {} try { await send("Network.deleteCookies", { name: "better-auth.session_token", url: baseUrl }); } catch {} try { ws.close(); } catch {} }
  if (targetId) { try { await fetch(`${cdp}/json/close/${targetId}`); } catch {} }
  if (memberIds.length) { try { await cleanupPool.query("DELETE FROM app.members WHERE id=ANY($1::uuid[])", [memberIds]); } catch (error) { failures.push(`member cleanup: ${error instanceof Error ? error.message : String(error)}`); } }
  for (const id of userIds.reverse()) { try { await authContext.internalAdapter.deleteUser(id); } catch (error) { failures.push(`user cleanup: ${error instanceof Error ? error.message : String(error)}`); } }
  try {
    const leftovers = await cleanupPool.query("SELECT (SELECT count(*) FROM app.members WHERE id=ANY($1::uuid[]))::int AS members,(SELECT count(*) FROM public.\"user\" WHERE id=ANY($2::text[]))::int AS users", [memberIds, userIds]);
    assert.equal(Number(leftovers.rows[0].members), 0);
    assert.equal(Number(leftovers.rows[0].users), 0);
    console.log("RUNTIME_FAILURE_QA_CLEANUP_PASS: temporary member and auth user verified absent");
  } catch (error) { failures.push(`cleanup verification: ${error instanceof Error ? error.message : String(error)}`); }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (failures.length) { console.error("RUNTIME_FAILURE_QA_CLEANUP_FAIL:", failures.join("; ")); process.exitCode = 1; }
}
