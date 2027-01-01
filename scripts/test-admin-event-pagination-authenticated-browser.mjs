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
    throw new Error(`Refusing event browser QA: ${label} connection is not the approved local database role.`);
  }
}
const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-EVENT-BROWSER-${suffix}`;
const createdUsers = [];
const eventIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-event-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({ name: "Temporary event pagination browser QA admin", email, emailVerified: true, role: "super_admin" });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["super_admin", user.id]);
  await context.internalAdapter.createAccount({ accountId: user.id, providerId: "credential", userId: user.id, password: await context.password.hash(password) });
  return { email, password };
}
async function signIn(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseUrl }, body: JSON.stringify({ email, password }) });
  assert.equal(response.status, 200);
  const cookie = response.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(cookie);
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
  assert.ok(result.success);
}
async function waitForEventPage(upcomingPage, pastPage, upcomingTotalPages, pastTotalPages) {
  let state = { path: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
    if (state.path === "/admin/content/events" && attempt === 8) {
      await cdpEvaluate("Array.from(document.querySelectorAll('button.workspace-list-trigger')).forEach(button=>{if(button.getAttribute('aria-expanded')==='false')button.click()})");
    }
    if (state.path === "/admin/content/events" && state.body.includes(prefix) &&
        state.body.includes(`Ukurasa ${upcomingPage} kati ya ${upcomingTotalPages}`) &&
        state.body.includes(`Ukurasa ${pastPage} kati ya ${pastTotalPages}`)) return state;
  }
  throw new Error(`Event browser state did not render; path ${state.path}; ${state.body.slice(-1500)}`);
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });
  const baseline = await appPool.query("SELECT count(*) FILTER (WHERE status IN ('draft','published') AND starts_at>=now())::int AS upcoming,count(*) FILTER (WHERE NOT (status IN ('draft','published') AND starts_at>=now()))::int AS past FROM app.church_events");
  const upcomingTotalPages = Math.ceil((baseline.rows[0].upcoming + 25) / 10);
  const pastTotalPages = Math.ceil((baseline.rows[0].past + 35) / 10);
  const admin = await createAdmin();
  const createdAt = "2999-01-01T12:00:00.000Z";
  const startsAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 60; index += 1) {
    const upcoming = index < 25;
    const status = upcoming ? (index % 2 === 0 ? "published" : "draft") : index < 55 ? "completed" : "cancelled";
    const inserted = await cleanupPool.query(
      "INSERT INTO app.church_events(event_number,title,event_type,starts_at,status,created_at) VALUES($1,$2,'general',$3::timestamptz,$4,$5::timestamptz) RETURNING id",
      [`${prefix}-${String(index).padStart(3,"0")}`, `${prefix} ${String(index).padStart(3,"0")}`, startsAt, status, createdAt],
    );
    eventIds.push(inserted.rows[0].id);
  }

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/content/events"), { method: "PUT" });
  assert.equal(targetResponse.status, 200);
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
  const startUrl = baseUrl + "/admin/content/events?upcomingPage=1&pastPage=1";
  await cdpSend("Page.navigate", { url: startUrl });
  await waitForEventPage(1, 1, upcomingTotalPages, pastTotalPages);
  const upcomingOne = await cdpEvaluate(`Array.from(document.querySelector('nav[aria-label="Upcoming event pages"]')?.parentElement?.querySelectorAll('article h4') ?? []).map(el=>el.innerText.trim())`);
  const pastOne = await cdpEvaluate(`Array.from(document.querySelector('nav[aria-label="Event archive pages"]')?.parentElement?.querySelectorAll('article h4') ?? []).map(el=>el.innerText.trim())`);
  assert.equal(upcomingOne.length, 10, "Upcoming page one must render ten events.");
  assert.equal(pastOne.length, 10, "Past page one must render ten events.");
  assert.ok(upcomingOne.every(title => title.startsWith(prefix)));
  assert.ok(pastOne.every(title => title.startsWith(prefix)));
  const upcomingNext = await cdpEvaluate(`document.querySelector('nav[aria-label="Upcoming event pages"] a[rel="next"]')?.href ?? null`);
  assert.ok(upcomingNext);
  const upcomingUrl = new URL(upcomingNext);
  assert.equal(upcomingUrl.pathname, "/admin/content/events", "Upcoming pagination must stay in the events workspace.");
  assert.equal(upcomingUrl.searchParams.get("upcomingPage"), "2");
  assert.equal(upcomingUrl.searchParams.get("pastPage"), "1", "Upcoming pagination must preserve the archive page.");
  await cdpSend("Page.navigate", { url: upcomingNext });
  await waitForEventPage(2, 1, upcomingTotalPages, pastTotalPages);
  const upcomingTwo = await cdpEvaluate(`Array.from(document.querySelector('nav[aria-label="Upcoming event pages"]')?.parentElement?.querySelectorAll('article h4') ?? []).map(el=>el.innerText.trim())`);
  assert.equal(upcomingTwo.length, 10);
  assert.ok(upcomingTwo.every(title => title.startsWith(prefix)));
  assert.ok(upcomingTwo.every(title => !upcomingOne.includes(title)), "Upcoming pages must not overlap.");
  const pastNext = await cdpEvaluate(`document.querySelector('nav[aria-label="Event archive pages"] a[rel="next"]')?.href ?? null`);
  assert.ok(pastNext);
  const pastUrl = new URL(pastNext);
  assert.equal(pastUrl.pathname, "/admin/content/events", "Archive pagination must stay in the events workspace.");
  assert.equal(pastUrl.searchParams.get("upcomingPage"), "2", "Archive pagination must preserve the upcoming page.");
  assert.equal(pastUrl.searchParams.get("pastPage"), "2");
  await cdpSend("Page.navigate", { url: pastNext });
  await waitForEventPage(2, 2, upcomingTotalPages, pastTotalPages);
  const pastTwo = await cdpEvaluate(`Array.from(document.querySelector('nav[aria-label="Event archive pages"]')?.parentElement?.querySelectorAll('article h4') ?? []).map(el=>el.innerText.trim())`);
  assert.equal(pastTwo.length, 10);
  assert.ok(pastTwo.every(title => title.startsWith(prefix)));
  assert.ok(pastTwo.every(title => !pastOne.includes(title)), "Archive pages must not overlap.");
  console.log("ADMIN_EVENT_AUTHENTICATED_BROWSER_PASS: upcoming and archive lists paginated independently, section route retained, other page state preserved, no overlap");
} catch (error) {
  console.error("ADMIN_EVENT_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (eventIds.length) {
    try {
      await cleanupPool.query("DELETE FROM app.event_registrations WHERE event_id=ANY($1::uuid[])", [eventIds]);
      await cleanupPool.query("DELETE FROM app.church_events WHERE id=ANY($1::uuid[])", [eventIds]);
    } catch (error) { cleanupFailures.push("event fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.church_events WHERE id=ANY($2::uuid[]))::int AS events',
      [createdUsers, eventIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("ADMIN_EVENT_BROWSER_QA_CLEANUP_PASS: temporary account and 60 event fixtures removed and verified absent");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("ADMIN_EVENT_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
