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
    throw new Error(`Refusing communication browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-COMMUNICATION-BROWSER-${suffix}`;
const createdUsers = [];
const announcementIds = [];
const campaignIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-communication-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: "Temporary communication pagination browser QA admin",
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

async function waitForCommunicationPage(tab, page, totalPages, marker) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    const tabMarker = tab === "email" ? /Prepare an email campaign|Andaa kampeni ya barua pepe/i : /Create announcement|Tengeneza tangazo/i;
    const pageMarker = new RegExp(`(?:Page|Ukurasa) ${page} \\/ ${totalPages}`, "i");
    if (state.path === "/admin/communication" && tabMarker.test(state.body) && pageMarker.test(state.body) && state.body.includes(marker)) return state;
  }
  throw new Error(`Communication ${tab} page ${page} did not render. Path: ${state.path}; search: ${state.search}; ${state.body.slice(-1600)}`);
}

async function readAnnouncementCards() {
  return cdpEvaluate(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Recent announcements|Matangazo ya hivi karibuni/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.innerText.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
}

async function readCampaignCards() {
  return cdpEvaluate(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Campaign drafts|Rasimu za kampeni/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.innerText.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
}

async function nextHref() {
  return cdpEvaluate("document.querySelector('nav a[rel=\"next\"]')?.href ?? null");
}

function assertNextUrl(raw, tab, page, announcementPage, campaignPage) {
  assert.ok(raw, "Expected a Next link on the current communication history page.");
  const url = new URL(raw);
  assert.equal(url.pathname, "/admin/communication");
  assert.equal(url.searchParams.get("tab"), tab);
  assert.equal(url.searchParams.get("page"), String(announcementPage));
  assert.equal(url.searchParams.get("campaignPage"), String(campaignPage));
  return raw;
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const [announcementBaseline, campaignBaseline] = await Promise.all([
    appPool.query("SELECT count(*)::int AS total FROM app.announcements"),
    appPool.query("SELECT count(*)::int AS total FROM app.email_campaigns"),
  ]);
  const admin = await createAdmin();
  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 60; index += 1) {
    const status = index < 20 ? "published" : index < 40 ? "draft" : index < 50 ? "archived" : "published";
    const publishAt = status === "published" ? "2020-01-01T00:00:00.000Z" : null;
    const expiresAt = index >= 50 ? "2020-01-02T00:00:00.000Z" : null;
    const inserted = await cleanupPool.query(
      "INSERT INTO app.announcements(announcement_number,title,body,status,publish_at,expires_at,created_at) VALUES($1,$2,'Synthetic local announcement history fixture.',$3,$4::timestamptz,$5::timestamptz,$6::timestamptz) RETURNING id",
      [`${prefix}-ANN-${String(index).padStart(3,"0")}`, `${prefix} announcement ${String(index).padStart(3,"0")}`, status, publishAt, expiresAt, createdAt],
    );
    announcementIds.push(inserted.rows[0].id);
  }
  for (let index = 0; index < 30; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.email_campaigns(campaign_number,title,subject,body,audience,status,recipient_count,created_at) VALUES($1,$2,$3,'Synthetic local campaign history fixture.','all_members','draft',0,$4::timestamptz) RETURNING id",
      [`${prefix}-CAMP-${String(index).padStart(3,"0")}`, `${prefix} campaign ${String(index).padStart(3,"0")}`, `${prefix} subject ${String(index).padStart(3,"0")}`, createdAt],
    );
    campaignIds.push(inserted.rows[0].id);
  }

  const [announcementTotalResult, campaignTotalResult] = await Promise.all([
    appPool.query("SELECT count(*)::int AS total FROM app.announcements"),
    appPool.query("SELECT count(*)::int AS total FROM app.email_campaigns"),
  ]);
  const announcementTotal = announcementTotalResult.rows[0].total;
  const campaignTotal = campaignTotalResult.rows[0].total;
  const announcementPages = Math.max(1, Math.ceil(announcementTotal / 25));
  const campaignPages = Math.max(1, Math.ceil(campaignTotal / 25));
  assert.equal(announcementTotal, announcementBaseline.rows[0].total + 60);
  assert.equal(campaignTotal, campaignBaseline.rows[0].total + 30);

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/communication"), { method: "PUT" });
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

  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/communication?tab=announcements&page=1&campaignPage=1` });
  await waitForCommunicationPage("announcements", 1, announcementPages, `${prefix} announcement`);
  const announcementsOne = await readAnnouncementCards();
  assert.equal(announcementsOne.length, 25, "Announcement history page one must render 25 fixture rows.");
  const announcementNextOne = assertNextUrl(await nextHref(), "announcements", 2, 2, 1);
  await cdpSend("Page.navigate", { url: announcementNextOne });
  await waitForCommunicationPage("announcements", 2, announcementPages, `${prefix} announcement`);
  const announcementsTwo = await readAnnouncementCards();
  assert.equal(announcementsTwo.length, 25);
  assert.ok(announcementsTwo.every(row => !announcementsOne.includes(row)), "Announcement pages one and two must not overlap.");
  const announcementNextTwo = assertNextUrl(await nextHref(), "announcements", 3, 3, 1);
  await cdpSend("Page.navigate", { url: announcementNextTwo });
  await waitForCommunicationPage("announcements", 3, announcementPages, `${prefix} announcement`);
  const announcementsThree = await readAnnouncementCards();
  assert.equal(announcementsThree.length, 10, "Announcement history page three must render the remaining ten fixture rows.");
  assert.ok(announcementsThree.every(row => !announcementsOne.includes(row) && !announcementsTwo.includes(row)));
  assert.equal(new Set([...announcementsOne,...announcementsTwo,...announcementsThree]).size, 60, "All 60 announcement fixtures must appear exactly once.");
  console.log("ANNOUNCEMENT_AUTHENTICATED_BROWSER_PASS: super-admin history, 25+25+10 traversal, archived/draft/expired rows in admin history, no overlap");

  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/communication?tab=email&page=3&campaignPage=1` });
  await waitForCommunicationPage("email", 1, campaignPages, `${prefix} campaign`);
  const campaignsOne = await readCampaignCards();
  assert.equal(campaignsOne.length, 25, "Campaign history page one must render 25 fixture rows.");
  const campaignNextOne = assertNextUrl(await nextHref(), "email", 2, 3, 2);
  await cdpSend("Page.navigate", { url: campaignNextOne });
  await waitForCommunicationPage("email", 2, campaignPages, `${prefix} campaign`);
  const campaignsTwo = await readCampaignCards();
  assert.equal(campaignsTwo.length, 5, "Campaign history page two must render the remaining five fixture rows.");
  assert.ok(campaignsTwo.every(row => !campaignsOne.includes(row)), "Campaign pages one and two must not overlap.");
  assert.equal(new Set([...campaignsOne,...campaignsTwo]).size, 30, "All 30 campaign fixtures must appear exactly once.");
  console.log("EMAIL_CAMPAIGN_AUTHENTICATED_BROWSER_PASS: super-admin history, 25+5 traversal, announcement page state preserved, no overlap");

  console.log("EMAIL_CAMPAIGN_NO_DELIVERY_SIDE_EFFECTS_PASS: browser QA did not invoke any send/retry action");
} catch (error) {
  console.error("COMMUNICATION_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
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
  if (campaignIds.length) {
    try { await cleanupPool.query("DELETE FROM app.email_campaign_recipients WHERE campaign_id=ANY($1::uuid[])", [campaignIds]); }
    catch (error) { cleanupFailures.push("campaign recipient cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try { await cleanupPool.query("DELETE FROM app.email_campaigns WHERE id=ANY($1::uuid[])", [campaignIds]); }
    catch (error) { cleanupFailures.push("campaign cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.announcements WHERE id=ANY($2::uuid[]))::int AS announcements,(SELECT count(*) FROM app.email_campaigns WHERE id=ANY($3::uuid[]))::int AS campaigns',
      [createdUsers, announcementIds, campaignIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("communication cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("COMMUNICATION_BROWSER_QA_CLEANUP_PASS: temporary account, 60 announcements and 30 campaigns removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("COMMUNICATION_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
