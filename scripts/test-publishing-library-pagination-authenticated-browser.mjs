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
    throw new Error(`Refusing publishing-library browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const mediaPrefix = `QA-MEDIA-BROWSER-${suffix}`;
const sermonPrefix = `QA-SERMON-BROWSER-${suffix}`;
const createdUsers = [];
const mediaIds = [];
const sermonIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-publishing-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({ name: "Temporary publishing browser QA admin", email, emailVerified: true, role: "super_admin" });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["super_admin", user.id]);
  await context.internalAdapter.createAccount({ accountId: user.id, providerId: "credential", userId: user.id, password: await context.password.hash(password) });
  return { email, password };
}
async function signIn(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST", headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `Better Auth sign-in failed: HTTP ${response.status}`);
  const cookie = response.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(cookie, "Better Auth did not issue the expected local session cookie.");
  const pair = cookie.split(";", 1)[0];
  const sessionResponse = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie: pair, origin: baseUrl } });
  assert.equal(sessionResponse.status, 200);
  assert.equal((await sessionResponse.json())?.user?.role, "super_admin");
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
async function waitForRoute(path, marker, pageText) {
  let state = { path: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
    if (state.path === path && attempt === 8) await cdpEvaluate("document.querySelector('button.workspace-list-trigger[aria-expanded=\"false\"]')?.click()");
    if (state.path === path && state.body.includes(marker) && state.body.includes(pageText)) return state;
  }
  throw new Error(`Publishing library did not render ${path} ${pageText}; current path ${state.path}; body tail: ${state.body.slice(-1800)}`);
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const admin = await createAdmin();
  const [mediaBaseline, sermonBaseline] = await Promise.all([appPool.query("SELECT count(*)::int AS total FROM app.media_assets"), appPool.query("SELECT count(*)::int AS total FROM app.sermons")]);
  const mediaTotalPages = Math.ceil((mediaBaseline.rows[0].total + 30) / 24);
  const sermonTotalPages = Math.ceil((sermonBaseline.rows[0].total + 30) / 24);
  for (let index = 0; index < 30; index += 1) {
    const createdAt = new Date(Date.UTC(2999, 0, 1 + index, 12, 0, 0)).toISOString();
    const media = await cleanupPool.query(
      `INSERT INTO app.media_assets
       (media_number,title,description,category,media_type,file_url,mime_type,file_size_bytes,alt_text,is_public,created_at)
       VALUES($1,$2,'Synthetic local pagination fixture','general','image',$3,'image/png',0,'QA fixture',false,$4::timestamptz) RETURNING id`,
      [`${mediaPrefix}-${String(index).padStart(3,"0")}`, `${mediaPrefix}-${String(index).padStart(3,"0")}`, `/api/media/files/${suffix}-${index}.png`, createdAt],
    );
    mediaIds.push(media.rows[0].id);
    const sermonDate = new Date(Date.UTC(2999, 0, 1 + index)).toISOString().slice(0, 10);
    const sermon = await cleanupPool.query(
      `INSERT INTO app.sermons (sermon_number,title,preacher,sermon_date,language,status,published_at,created_at)
       VALUES($1,$2,'Pagination QA',$3::date,'en','draft',NULL,$4::timestamptz) RETURNING id`,
      [`${sermonPrefix}-${String(index).padStart(3,"0")}`, `${sermonPrefix}-${String(index).padStart(3,"0")}`, sermonDate, createdAt],
    );
    sermonIds.push(sermon.rows[0].id);
  }

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/content/resources"), { method: "PUT" });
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

  await cdpSend("Page.navigate", { url: baseUrl + "/admin/content/resources?mediaPage=1&sermonPage=1" });
  await waitForRoute("/admin/content/resources", mediaPrefix, `Ukurasa 1 kati ya ${mediaTotalPages}`);
  const mediaFirst = await cdpEvaluate("Array.from(document.querySelectorAll('#resources article h3')).map(el=>el.innerText.trim())");
  assert.equal(mediaFirst.length, 24, "Resource library page one must render 24 items.");
  const mediaNext = await cdpEvaluate(`document.querySelector('nav[aria-label="Resource library pages"] a[rel="next"]')?.href ?? null`);
  assert.ok(mediaNext, "Resource library Next link must be available.");
  const mediaNextUrl = new URL(mediaNext);
  assert.equal(mediaNextUrl.searchParams.get("mediaPage"), "2");
  assert.equal(mediaNextUrl.searchParams.get("sermonPage"), "1", "Media pagination must preserve publication page state.");
  await cdpSend("Page.navigate", { url: mediaNext });
  await waitForRoute("/admin/content/resources", mediaPrefix, `Ukurasa 2 kati ya ${mediaTotalPages}`);
  const mediaSecond = await cdpEvaluate("Array.from(document.querySelectorAll('#resources article h3')).map(el=>el.innerText.trim())");
  assert.equal(mediaSecond.filter(title => title.startsWith(mediaPrefix)).length, 6, "Resource library page two must render the remaining six synthetic items.");
  assert.ok(mediaSecond.every(title => !mediaFirst.includes(title)), "Resource library pages must not overlap.");
  console.log("MEDIA_AUTHENTICATED_BROWSER_PASS: 24+6 traversal, accurate totals, no overlap, publication page state preserved");

  await cdpSend("Page.navigate", { url: baseUrl + "/admin/content/articles?sermonPage=1&mediaPage=1" });
  await waitForRoute("/admin/content/articles", sermonPrefix, `Ukurasa 1 kati ya ${sermonTotalPages}`);
  const sermonFirst = await cdpEvaluate("Array.from(document.querySelectorAll('#publications article h3')).map(el=>el.innerText.trim())");
  assert.equal(sermonFirst.length, 24, "Publication page one must render 24 items.");
  const sermonNext = await cdpEvaluate(`document.querySelector('nav[aria-label="Publication pages"] a[rel="next"]')?.href ?? null`);
  assert.ok(sermonNext, "Publication Next link must be available.");
  const sermonNextUrl = new URL(sermonNext);
  assert.equal(sermonNextUrl.searchParams.get("sermonPage"), "2");
  assert.equal(sermonNextUrl.searchParams.get("mediaPage"), "1", "Publication pagination must preserve resource page state.");
  await cdpSend("Page.navigate", { url: sermonNext });
  await waitForRoute("/admin/content/articles", sermonPrefix, `Ukurasa 2 kati ya ${sermonTotalPages}`);
  const sermonSecond = await cdpEvaluate("Array.from(document.querySelectorAll('#publications article h3')).map(el=>el.innerText.trim())");
  assert.equal(sermonSecond.filter(title => title.startsWith(sermonPrefix)).length, 6, "Publication page two must render the remaining six synthetic items.");
  assert.ok(sermonSecond.every(title => !sermonFirst.includes(title)), "Publication pages must not overlap.");
  console.log("PUBLICATION_AUTHENTICATED_BROWSER_PASS: 24+6 traversal, accurate totals, no overlap, media page state preserved");
} catch (error) {
  console.error("PUBLISHING_LIBRARY_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (mediaIds.length) {
    try { await cleanupPool.query("DELETE FROM app.media_assets WHERE id=ANY($1::uuid[])", [mediaIds]); }
    catch (error) { cleanupFailures.push("media fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (sermonIds.length) {
    try { await cleanupPool.query("DELETE FROM app.sermons WHERE id=ANY($1::uuid[])", [sermonIds]); }
    catch (error) { cleanupFailures.push("sermon fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.media_assets WHERE id=ANY($2::uuid[]))::int AS media,(SELECT count(*) FROM app.sermons WHERE id=ANY($3::uuid[]))::int AS sermons',
      [createdUsers, mediaIds, sermonIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("PUBLISHING_LIBRARY_BROWSER_QA_CLEANUP_PASS: temporary account, 30 private media records and 30 draft publications removed");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("PUBLISHING_LIBRARY_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
