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
    throw new Error(`Refusing visitor browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-VISITOR-BROWSER-${suffix}`;
const createdUsers = [];
const visitorIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-visitor-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: "Temporary local visitor browser QA admin",
    email,
    emailVerified: true,
    role: "super_admin",
  });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["super_admin", user.id]);
  await context.internalAdapter.createAccount({
    accountId: user.id, providerId: "credential", userId: user.id,
    password: await context.password.hash(password),
  });
  return { email, password };
}

async function signIn(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST", headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `Better Auth sign-in failed: HTTP ${response.status}`);
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="));
  assert.ok(cookie, "Better Auth did not issue the expected local session cookie.");
  const cookiePair = cookie.split(";", 1)[0];
  const sessionResponse = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie: cookiePair, origin: baseUrl } });
  assert.equal(sessionResponse.status, 200);
  assert.equal((await sessionResponse.json())?.user?.role, "super_admin");
  return cookiePair;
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
async function setCookie(cookiePair) {
  const result = await cdpSend("Network.setCookie", {
    name: "better-auth.session_token", value: cookiePair.slice("better-auth.session_token=".length),
    url: baseUrl, httpOnly: true, secure: false, sameSite: "Lax",
  });
  assert.ok(result.success, "Could not set temporary local QA browser session cookie.");
}
async function waitForVisitorPage(expectedPage) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    if (state.path === "/admin/visitors" && state.body.includes(prefix) &&
        state.body.includes(expectedPage === 1 ? "Page 1 of 2" : "Page 2 of 2")) return state;
    if (state.path === "/admin/visitors" && state.body.includes(prefix) &&
        state.body.includes(expectedPage === 1 ? "Ukurasa 1 kati ya 2" : "Ukurasa 2 kati ya 2")) return state;
  }
  throw new Error(`Visitor browser page ${expectedPage} did not render. Current path: ${state.path}`);
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const admin = await createAdmin();
  const baseline = await appPool.query("SELECT count(*)::int AS total FROM app.visitors WHERE lower(visitor_number) LIKE lower($1)", [`${prefix}%`]);
  assert.equal(baseline.rows[0].total, 0);
  for (let index = 0; index < 30; index += 1) {
    const visitDate = new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10);
    const inserted = await cleanupPool.query(
      `INSERT INTO app.visitors
        (visitor_number,first_name,last_name,phone_number,visit_date,first_visit,source,status,preferred_locale,consent_to_contact,next_follow_up_at)
       VALUES($1,'Pagination QA',$2,$3,$4::date,true,'other','new','en',false,'1900-01-01'::date)
       RETURNING id`,
      [`${prefix}-${String(index).padStart(3,"0")}`, `${prefix}-${String(index).padStart(3,"0")}`,
       `+255QA${suffix.slice(0,8)}${String(index).padStart(2,"0")}`, visitDate],
    );
    visitorIds.push(inserted.rows[0].id);
  }

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/visitors"), { method: "PUT" });
  assert.equal(targetResponse.status, 200, "Local Chrome DevTools endpoint is unavailable.");
  const target = await targetResponse.json();
  browserTargetId = target.id;
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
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
  const searchUrl = baseUrl + "/admin/visitors?q=" + encodeURIComponent(prefix);
  await cdpSend("Page.navigate", { url: searchUrl });
  const pageOne = await waitForVisitorPage(1);
  assert.ok(pageOne.body.includes("30"), "Visitor directory must display the filtered full record count.");
  const firstRows = await cdpEvaluate("Array.from(document.querySelectorAll('tbody tr')).map(row => row.innerText.trim())");
  assert.equal(firstRows.length, 25, "Visitor page one must render 25 records.");
  assert.ok(firstRows.every(row => row.includes(prefix)), "Visitor page one must retain the search filter.");
  const nextHref = await cdpEvaluate(`document.querySelector('nav[aria-label="Visitor pages"] a[rel="next"]')?.href ?? null`);
  assert.ok(nextHref, "Visitor Next link must be available.");
  const nextUrl = new URL(nextHref);
  assert.equal(nextUrl.searchParams.get("q"), prefix, "Visitor Next must preserve the search query.");
  assert.equal(nextUrl.searchParams.get("page"), "2");
  await cdpSend("Page.navigate", { url: nextHref });
  await waitForVisitorPage(2);
  const secondRows = await cdpEvaluate("Array.from(document.querySelectorAll('tbody tr')).map(row => row.innerText.trim())");
  assert.equal(secondRows.length, 5, "Visitor page two must render the remaining five records.");
  assert.ok(secondRows.every(row => row.includes(prefix)), "Visitor page two must retain the search filter.");
  assert.ok(secondRows.every(row => !firstRows.includes(row)), "Visitor pages must not overlap.");
  console.log("VISITOR_AUTHENTICATED_BROWSER_PASS: super-admin sign-in, 30 matching records, 25+5 traversal, search-preserving navigation, no overlap");
} catch (error) {
  console.error("VISITOR_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (visitorIds.length) {
    try { await cleanupPool.query("DELETE FROM app.visitors WHERE id=ANY($1::uuid[])", [visitorIds]); }
    catch (error) { cleanupFailures.push("visitor fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.visitors WHERE id=ANY($2::uuid[]))::int AS visitors',
      [createdUsers, visitorIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("VISITOR_BROWSER_QA_CLEANUP_PASS: temporary account and 30 visitor fixtures removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("VISITOR_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
