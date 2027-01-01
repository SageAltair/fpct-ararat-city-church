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
    throw new Error(`Refusing ministry activity browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-MINISTRY-ACTIVITY-BROWSER-${suffix}`;
const createdUsers = [];
const ministryIds = [];
const activityIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-ministry-activity-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: "Temporary ministry activity browser QA admin",
    email,
    emailVerified: true,
    role: "super_admin",
  });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["super_admin", user.id]);
  await context.internalAdapter.createAccount({
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: await context.password.hash(password),
  });
  return { email, password };
}

async function signIn(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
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
  if (result.exceptionDetails || result.result?.subtype === "error") {
    throw new Error(result.result?.description ?? result.exceptionDetails?.text ?? "Browser evaluation failed.");
  }
  return result.result?.value;
}

async function setCookie(pair) {
  const result = await cdpSend("Network.setCookie", {
    name: "better-auth.session_token",
    value: pair.slice("better-auth.session_token=".length),
    url: baseUrl,
    httpOnly: true,
    secure: false,
    sameSite: "Lax",
  });
  assert.ok(result.success);
}

async function waitForPage(page) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    const pageMarker = new RegExp(`(?:Page|Ukurasa) ${page} \/ 3`);
    if (state.path === `/admin/ministries/${ministryIds[0]}` &&
        state.body.includes(prefix) && pageMarker.test(state.body)) return state;
  }
  throw new Error(`Ministry activity page ${page} did not render. Path: ${state.path}; search: ${state.search}; ${state.body.slice(-1600)}`);
}

async function readActivityTitles() {
  return cdpEvaluate(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Activities|Shughuli/.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article h3') ?? []).map(el=>el.innerText.trim()).filter(title=>title.startsWith(${JSON.stringify(prefix)}))`);
}

async function nextHref() {
  return cdpEvaluate("Array.from(document.querySelectorAll('nav a[rel=\"next\"]')).map(link=>link.href)[0] ?? null");
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const admin = await createAdmin();
  const ministry = await cleanupPool.query(
    "INSERT INTO app.ministries(name,description,status) VALUES($1,'Synthetic local pagination browser fixture','active') RETURNING id",
    [prefix],
  );
  ministryIds.push(ministry.rows[0].id);
  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 45; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.ministry_activities(ministry_id,title,activity_type,activity_date,location,description,attendance_count,outcome,status,created_at) VALUES($1,$2,'meeting','2999-01-01','Local QA room','Synthetic activity pagination record',0,'QA only','completed',$3::timestamptz) RETURNING id",
      [ministryIds[0], `${prefix} ${String(index).padStart(3,"0")}`, createdAt],
    );
    activityIds.push(inserted.rows[0].id);
  }

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(`${baseUrl}/admin/ministries/${ministryIds[0]}`), { method: "PUT" });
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

  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/ministries/${ministryIds[0]}?activityPage=1` });
  const pageOne = await waitForPage(1);
  assert.match(pageOne.body, /(?:Total activities|Shughuli zote)\s*45/i, "Summary must report all 45 activities, not only the current page.");
  const titlesOne = await readActivityTitles();
  assert.equal(titlesOne.length, 20, "Activity page one must render 20 records.");
  assert.ok(titlesOne.every(title => title.startsWith(prefix)));
  const pageTwoHref = await nextHref();
  assert.ok(pageTwoHref);
  const pageTwoUrl = new URL(pageTwoHref);
  assert.equal(pageTwoUrl.pathname, `/admin/ministries/${ministryIds[0]}`);
  assert.equal(pageTwoUrl.searchParams.get("activityPage"), "2");

  await cdpSend("Page.navigate", { url: pageTwoHref });
  const pageTwo = await waitForPage(2);
  assert.match(pageTwo.body, /(?:Total activities|Shughuli zote)\s*45/i);
  const titlesTwo = await readActivityTitles();
  assert.equal(titlesTwo.length, 20, "Activity page two must render 20 records.");
  assert.ok(titlesTwo.every(title => !titlesOne.includes(title)), "Activity page one and page two must not overlap.");
  const pageThreeHref = await nextHref();
  assert.ok(pageThreeHref);
  const pageThreeUrl = new URL(pageThreeHref);
  assert.equal(pageThreeUrl.searchParams.get("activityPage"), "3");

  await cdpSend("Page.navigate", { url: pageThreeHref });
  const pageThree = await waitForPage(3);
  assert.match(pageThree.body, /(?:Total activities|Shughuli zote)\s*45/i);
  const titlesThree = await readActivityTitles();
  assert.equal(titlesThree.length, 5, "Activity page three must render the remaining five records.");
  assert.ok(titlesThree.every(title => !titlesOne.includes(title) && !titlesTwo.includes(title)), "Activity page three must not overlap earlier pages.");
  assert.equal(new Set([...titlesOne,...titlesTwo,...titlesThree]).size, 45, "All 45 activities must appear exactly once.");
  console.log("MINISTRY_ACTIVITY_AUTHENTICATED_BROWSER_PASS: super-admin session, 20+20+5 traversal, full summary total, page links and no overlap");
} catch (error) {
  console.error("MINISTRY_ACTIVITY_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (activityIds.length) {
    try { await cleanupPool.query("DELETE FROM app.ministry_activities WHERE id=ANY($1::uuid[])", [activityIds]); }
    catch (error) { cleanupFailures.push("activity fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (ministryIds.length) {
    try { await cleanupPool.query("DELETE FROM app.ministries WHERE id=ANY($1::uuid[])", [ministryIds]); }
    catch (error) { cleanupFailures.push("ministry fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.ministries WHERE id=ANY($2::uuid[]))::int AS ministries,(SELECT count(*) FROM app.ministry_activities WHERE id=ANY($3::uuid[]))::int AS activities',
      [createdUsers, ministryIds, activityIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MINISTRY_ACTIVITY_BROWSER_QA_CLEANUP_PASS: temporary account, ministry and 45 activities removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MINISTRY_ACTIVITY_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
