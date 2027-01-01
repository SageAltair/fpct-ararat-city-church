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
    throw new Error(`Refusing pastoral-care browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prayerPrefix = `QA-CARE-BROWSER-${suffix}`;
const casePrefix = `QA-CASE-BROWSER-${suffix}`;
const responseSentinel = `PRIVATE-CARE-NOTE-${suffix}`;
const createdUsers = [];
let memberId = null;
const prayerIds = [];
const caseIds = [];
let browserTargetId = null;
let ws = null;
const cleanupFailures = [];
let cdpSequence = 0;
const cdpPending = new Map();

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createAccount(role) {
  const email = `qa-care-browser-${role}-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: `Temporary local care browser QA ${role}`,
    email,
    emailVerified: true,
    role,
  });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', [role, user.id]);
  await context.internalAdapter.createAccount({
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: await context.password.hash(password),
  });
  return { user, email, password };
}

async function signIn(email, password, expectedRole) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `Better Auth sign-in failed: HTTP ${response.status}`);
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="));
  assert.ok(cookie, "Better Auth did not issue the expected local session cookie.");
  const cookiePair = cookie.split(";", 1)[0];
  const sessionResponse = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie: cookiePair, origin: baseUrl } });
  assert.equal(sessionResponse.status, 200);
  const session = await sessionResponse.json();
  assert.equal(session?.user?.role, expectedRole);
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
  if (result.exceptionDetails || result.result?.subtype === "error") {
    throw new Error(result.result?.description ?? result.exceptionDetails?.text ?? "Browser evaluation failed.");
  }
  return result.result?.value;
}

async function navigateAndRead(url, expectedText, forbiddenText = null) {
  const targetUrl = new URL(url);
  await cdpSend("Page.navigate", { url: targetUrl.href });
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    if (state.path === targetUrl.pathname && state.search === targetUrl.search &&
        state.body.includes(expectedText) && (!forbiddenText || !state.body.includes(forbiddenText))) return state;
  }
  throw new Error(`Browser did not render the expected page state for ${targetUrl.pathname}${targetUrl.search}. Current path: ${state.path}`);
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const superAdmin = await createAccount("super_admin");
  const member = await createAccount("member");
  const memberRow = await cleanupPool.query(
    "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,$4,'active') RETURNING id",
    [`QA-CARE-MEMBER-${suffix}`, member.user.id, "Browser QA", "Member"],
  );
  memberId = memberRow.rows[0].id;

  const createdAtBase = Date.UTC(2999, 0, 1, 12, 0, 0);
  for (let index = 0; index < 45; index += 1) {
    const inserted = await cleanupPool.query(
      `INSERT INTO app.prayer_requests
        (request_number,member_id,submitted_by,requester_name,subject,request_text,confidentiality,status,assigned_to,response_notes,created_at)
       VALUES($1,$2,$3,$4,$5,$6,'pastoral','open',$7,$8,$9::timestamptz) RETURNING id`,
      [
        `${prayerPrefix}-${String(index).padStart(3, "0")}`,
        memberId,
        member.user.id,
        "Synthetic browser QA member",
        `${prayerPrefix} subject ${String(index).padStart(3, "0")}`,
        "Synthetic prayer request. No personal or pastoral details.",
        superAdmin.user.id,
        responseSentinel,
        new Date(createdAtBase + index * 1000).toISOString(),
      ],
    );
    prayerIds.push(inserted.rows[0].id);
  }

  for (let index = 0; index < 25; index += 1) {
    const inserted = await cleanupPool.query(
      `INSERT INTO app.pastoral_cases
        (case_number,member_id,case_type,priority,status,assigned_to,opened_by,summary,created_at)
       VALUES($1,$2,'spiritual_growth','normal','open',$3,$3,$4,$5::timestamptz) RETURNING id`,
      [
        `${casePrefix}-${String(index).padStart(3, "0")}`,
        memberId,
        superAdmin.user.id,
        "Synthetic browser QA care case. No personal or pastoral details.",
        new Date(createdAtBase + index * 1000).toISOString(),
      ],
    );
    caseIds.push(inserted.rows[0].id);
  }

  const prayerTotal = (await appPool.query("SELECT count(*)::int AS total FROM app.prayer_requests")).rows[0].total;
  const caseTotal = (await appPool.query("SELECT count(*)::int AS total FROM app.pastoral_cases")).rows[0].total;
  const superAdminCookie = await signIn(superAdmin.email, superAdmin.password, "super_admin");
  const memberCookie = await signIn(member.email, member.password, "member");

  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/care"), { method: "PUT" });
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

  const setCookie = async (cookiePair) => {
    const value = cookiePair.slice("better-auth.session_token=".length);
    const result = await cdpSend("Network.setCookie", {
      name: "better-auth.session_token", value, url: baseUrl,
      httpOnly: true, secure: false, sameSite: "Lax",
    });
    assert.ok(result.success, "Could not set temporary local QA browser session cookie.");
  };

  await setCookie(superAdminCookie);
  const initial = await navigateAndRead(baseUrl + "/admin/care", prayerPrefix + " subject 044");
  assert.equal(initial.path, "/admin/care", "Super-admin must reach the Care workspace.");
  assert.ok(initial.body.includes(casePrefix + "-024"), "First case page must include the newest synthetic case.");

  const navState = await cdpEvaluate(`(() => {
    const navs = Array.from(document.querySelectorAll('nav[aria-label]'));
    const prayer = navs.find(n => n.getAttribute('aria-label') === 'Prayer request pages');
    const care = navs.find(n => n.getAttribute('aria-label') === 'Pastoral case pages');
    return {
      prayerText: prayer?.innerText ?? '',
      caseText: care?.innerText ?? '',
      prayerNext: prayer?.querySelector('a[rel="next"]')?.href ?? null,
      caseNext: care?.querySelector('a[rel="next"]')?.href ?? null
    };
  })()`);
  assert.ok(navState.prayerNext && navState.caseNext, "Both independent pagination controls must be visible.");
  assert.ok(navState.prayerText.includes(String(prayerTotal)), "Prayer pagination must show the full database count.");
  assert.ok(navState.caseText.includes(String(caseTotal)), "Pastoral case pagination must show the full database count.");

  const prayerPageTwoUrl = new URL(navState.prayerNext);
  assert.equal(prayerPageTwoUrl.searchParams.get("prayerPage"), "2");
  assert.equal(prayerPageTwoUrl.searchParams.get("casePage"), null, "Prayer navigation must not change the case page.");
  const prayerPageTwo = await navigateAndRead(prayerPageTwoUrl.href, prayerPrefix + " subject 024", prayerPrefix + " subject 044");
  assert.ok(!prayerPageTwo.body.includes(prayerPrefix + " subject 044"), "Prayer page two must not repeat page-one records.");
  assert.ok(prayerPageTwo.body.includes(casePrefix + "-024"), "Prayer navigation must preserve case page one.");

  const caseNext = await cdpEvaluate(`Array.from(document.querySelectorAll('nav[aria-label="Pastoral case pages"] a[rel="next"]'))[0]?.href ?? null`);
  assert.ok(caseNext, "Pastoral case Next link must remain available on prayer page two.");
  const combinedUrl = new URL(caseNext);
  assert.equal(combinedUrl.searchParams.get("prayerPage"), "2", "Case navigation must preserve the current prayer page.");
  assert.equal(combinedUrl.searchParams.get("casePage"), "2");
  const combinedPage = await navigateAndRead(combinedUrl.href, casePrefix + "-004", casePrefix + "-024");
  assert.ok(combinedPage.body.includes(casePrefix + "-004"), "Case page two must include its remaining synthetic records.");
  assert.ok(!combinedPage.body.includes(casePrefix + "-024"), "Case page two must not repeat page-one records.");

  const prayerPrevious = await cdpEvaluate(`Array.from(document.querySelectorAll('nav[aria-label="Prayer request pages"] a[rel="prev"]'))[0]?.href ?? null`);
  assert.ok(prayerPrevious, "Prayer Previous link must be available on page two.");
  const restoredPrayer = await navigateAndRead(prayerPrevious, prayerPrefix + " subject 044", prayerPrefix + " subject 024");
  const restoredParams = new URLSearchParams(restoredPrayer.search);
  assert.equal(restoredParams.get("prayerPage"), null, "Prayer Previous must return to the default first page.");
  assert.equal(restoredParams.get("casePage"), "2", "Prayer Previous must preserve case page two.");
  assert.ok(restoredPrayer.body.includes(prayerPrefix + " subject 044"), "Prayer page one must be restored.");

  await setCookie(memberCookie);
  await cdpSend("Page.navigate", { url: baseUrl + "/admin/care" });
  let memberPage = { path: "/admin/care", body: "" };
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await delay(250);
    memberPage = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
    if (memberPage.path !== "/admin/care") break;
  }
  assert.notEqual(memberPage.path, "/admin/care", "A member must not enter the staff Care workspace.");

  console.log("CARE_SUPER_ADMIN_AUTHENTICATED_BROWSER_PASS");
  console.log("CARE_PRAYER_PAGINATION_BROWSER_PASS: full count, page-two traversal, no overlap");
  console.log("CARE_CASE_PAGINATION_BROWSER_PASS: full count, page-two traversal, no overlap");
  console.log("CARE_INDEPENDENT_PAGINATION_BROWSER_PASS: changing one queue preserves the other queue page");
  console.log("CARE_MEMBER_ROLE_ACCESS_DENIED_PASS");
} catch (error) {
  console.error("PASTORAL_CARE_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (prayerIds.length) {
    try { await cleanupPool.query("DELETE FROM app.prayer_requests WHERE id=ANY($1::uuid[])", [prayerIds]); }
    catch (error) { cleanupFailures.push("prayer fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (caseIds.length) {
    try { await cleanupPool.query("DELETE FROM app.pastoral_cases WHERE id=ANY($1::uuid[])", [caseIds]); }
    catch (error) { cleanupFailures.push("case fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberId) {
    try { await cleanupPool.query("DELETE FROM app.members WHERE id=$1", [memberId]); }
    catch (error) { cleanupFailures.push("member fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=$2)::int AS members,(SELECT count(*) FROM app.prayer_requests WHERE id=ANY($3::uuid[]))::int AS prayers,(SELECT count(*) FROM app.pastoral_cases WHERE id=ANY($4::uuid[]))::int AS cases',
      [createdUsers, memberId, prayerIds, caseIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("CARE_BROWSER_QA_CLEANUP_PASS: temporary accounts, member, 45 prayer requests and 25 cases removed");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("CARE_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
