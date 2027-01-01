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
    throw new Error(`Refusing member announcement browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { listMemberAnnouncementsPage } = await import("../src/modules/communication/infrastructure/announcement-targeting.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-MEMBER-ANNOUNCEMENT-BROWSER-${suffix}`;
const userIds = [];
const memberIds = [];
const announcementIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createMember() {
  const email = `qa-member-announcement-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: "Temporary member announcement browser QA",
    email,
    emailVerified: true,
    role: "member",
  });
  userIds.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["member", user.id]);
  await context.internalAdapter.createAccount({
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: await context.password.hash(password),
  });
  const member = await cleanupPool.query(
    "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status,preferred_locale) VALUES($1,$2,'QA Member','Announcement','active','en') RETURNING id",
    [`QA-MEMBER-ANNOUNCEMENT-${suffix}`, user.id],
  );
  memberIds.push(member.rows[0].id);
  return { id: user.id, email, password };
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
  assert.equal((await session.json())?.user?.role, "member");
  return pair;
}

function cdpSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++cdpSequence;
    const timer = setTimeout(() => { cdpPending.delete(id); reject(new Error(`CDP command timed out: ${method}`)); }, 10000);
    cdpPending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    try { ws.send(JSON.stringify({ id, method, params })); } catch (error) { clearTimeout(timer); cdpPending.delete(id); reject(error); }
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

async function waitForPage(page, totalPages) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    if (state.path === "/announcements" &&
        state.body.includes(prefix) &&
        state.body.includes(`Ukurasa ${page}/${totalPages}`)) return state;
  }
  throw new Error(`Member announcement page ${page} did not render. Search: ${state.search}; ${state.body.slice(-1400)}`);
}

async function readCards() {
  return cdpEvaluate(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
}

async function verifyResponsiveRoute(page, totalPages) {
  await cdpSend("Page.navigate", { url: baseUrl + "/announcements?page=" + page });
  await waitForPage(page, totalPages);
  for (const width of [320, 375, 768, 1280]) {
    await cdpSend("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await delay(120);
    const metrics = await cdpEvaluate("(()=>({width:innerWidth,client:document.documentElement.clientWidth,root:document.documentElement.scrollWidth,body:document.body.scrollWidth,articles:[...document.querySelectorAll('article')].filter(a=>a.innerText.includes('QA-MEMBER-ANNOUNCEMENT-BROWSER-')).map(a=>{const r=a.getBoundingClientRect();return {left:Math.round(r.left),right:Math.round(r.right)}}) }))()");
    assert.ok(metrics.root <= metrics.client + 1 && metrics.body <= metrics.client + 1, 'Horizontal overflow at '+width+'px on /announcements: '+JSON.stringify(metrics));
    assert.ok(metrics.articles.every(item => item.left >= -1 && item.right <= width + 1), 'Announcement escaped viewport at '+width+'px: '+JSON.stringify(metrics));
  }
  await cdpSend("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const member = await createMember();
  const baseline = await listMemberAnnouncementsPage(member.id, 20, 0);
  for (let index = 0; index < 45; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.announcements(announcement_number,title,body,status,publish_at,target_mode,notification_category,created_at) VALUES($1,$2,'Synthetic member announcement history fixture.','published',now(),'all_members','announcement','2999-01-01T12:00:00.000Z'::timestamptz) RETURNING id",
      [`${prefix}-${String(index).padStart(3,"0")}`, `${prefix} announcement ${String(index).padStart(3,"0")}`],
    );
    announcementIds.push(inserted.rows[0].id);
  }
  const result = await listMemberAnnouncementsPage(member.id, 20, 0);
  assert.equal(result.total, baseline.total + 45);
  assert.equal(result.rows.length, 20);
  const totalPages = Math.ceil(result.total / 20);
  assert.ok(totalPages >= 3);

  const cookie = await signIn(member.email, member.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/announcements"), { method: "PUT" });
  assert.equal(targetResponse.status, 200, "Local Chrome DevTools endpoint is unavailable.");
  const target = await targetResponse.json();
  browserTargetId = target.id;
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onerror = error => { for (const pending of cdpPending.values()) pending.reject(error); cdpPending.clear(); };
  ws.onclose = () => { for (const pending of cdpPending.values()) pending.reject(new Error("CDP WebSocket closed.")); cdpPending.clear(); };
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

  await verifyResponsiveRoute(1,totalPages);
  console.log("MEMBER_ANNOUNCEMENT_RESPONSIVE_BROWSER_PASS: authenticated announcement history at 320, 375, 768 and 1280px");

  await cdpSend("Page.navigate", { url: `${baseUrl}/announcements?page=1` });
  await waitForPage(1,totalPages);
  const pageOne = await readCards();
  assert.equal(pageOne.length,20);
  const pageTwoHref = await cdpEvaluate(`document.querySelector('a[href*="page=2"]')?.href ?? null`);
  assert.ok(pageTwoHref);
  const pageTwoUrl = new URL(pageTwoHref);
  assert.equal(pageTwoUrl.pathname,"/announcements");
  assert.equal(pageTwoUrl.searchParams.get("page"),"2");
  await cdpSend("Page.navigate",{url:pageTwoHref});
  await waitForPage(2,totalPages);
  const pageTwo = await readCards();
  assert.equal(pageTwo.length,20);
  assert.ok(pageTwo.every(card=>!pageOne.includes(card)));
  const pageThreeHref = await cdpEvaluate(`document.querySelector('a[href*="page=3"]')?.href ?? null`);
  assert.ok(pageThreeHref);
  const pageThreeUrl = new URL(pageThreeHref);
  assert.equal(pageThreeUrl.pathname,"/announcements");
  assert.equal(pageThreeUrl.searchParams.get("page"),"3");
  await cdpSend("Page.navigate",{url:pageThreeHref});
  await waitForPage(3,totalPages);
  const pageThree = await readCards();
  assert.equal(pageThree.length,5);
  assert.ok(pageThree.every(card=>!pageOne.includes(card)&&!pageTwo.includes(card)));
  assert.equal(new Set([...pageOne,...pageTwo,...pageThree]).size,45);
  console.log("MEMBER_ANNOUNCEMENT_AUTHENTICATED_BROWSER_PASS: member session, recipient-scoped 20+20+5 traversal, full counts, no overlap");
} catch (error) {
  console.error("MEMBER_ANNOUNCEMENT_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (announcementIds.length) {
    try { await cleanupPool.query("DELETE FROM app.announcement_ministry_targets WHERE announcement_id=ANY($1::uuid[])", [announcementIds]); }
    catch (error) { cleanupFailures.push("announcement target cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try { await cleanupPool.query("DELETE FROM app.announcements WHERE id=ANY($1::uuid[])", [announcementIds]); }
    catch (error) { cleanupFailures.push("announcement cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberIds.length) {
    try { await cleanupPool.query("DELETE FROM app.members WHERE id=ANY($1::uuid[])", [memberIds]); }
    catch (error) { cleanupFailures.push("member cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of userIds.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary member cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.announcements WHERE id=ANY($3::uuid[]))::int AS announcements',
      [userIds,memberIds,announcementIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("announcement cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_ANNOUNCEMENT_BROWSER_QA_CLEANUP_PASS: temporary member, profile and 45 announcements removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_ANNOUNCEMENT_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
