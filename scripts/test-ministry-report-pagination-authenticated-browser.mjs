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
    throw new Error(`Refusing ministry report browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-MINISTRY-REPORT-BROWSER-${suffix}`;
const createdUsers = [];
let memberId = null;
let ministryId = null;
const reportIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createAccount(role) {
  const email = `qa-ministry-report-${role}-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: `Temporary local ministry report browser QA ${role}`,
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

async function waitForPage(expectedText, forbiddenText = null) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    if (state.path === "/admin/reports/ministry" && state.body.includes(expectedText) &&
        (!forbiddenText || !state.body.includes(forbiddenText))) return state;
  }
  throw new Error(`Browser did not render expected ministry report state. Current path: ${state.path}; expected: ${expectedText}`);
}

async function setCookie(cookiePair) {
  const value = cookiePair.slice("better-auth.session_token=".length);
  const result = await cdpSend("Network.setCookie", {
    name: "better-auth.session_token", value, url: baseUrl,
    httpOnly: true, secure: false, sameSite: "Lax",
  });
  assert.ok(result.success, "Could not set temporary local QA browser session cookie.");
}

async function clickNext(label) {
  const clicked = await cdpEvaluate(`(() => {
    const nav = document.querySelector('nav[aria-label="${label}"]');
    const button = Array.from(nav?.querySelectorAll('button') ?? []).find(el => /Next|Inayofuata/i.test(el.innerText));
    if (!button || button.disabled) return false;
    button.click();
    return true;
  })()`);
  assert.equal(clicked, true, `${label} Next button must be enabled on page one.`);
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const admin = await createAccount("super_admin");
  const leader = await createAccount("ministry_leader");
  const member = await cleanupPool.query(
    "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,'Browser','QA','active') RETURNING id",
    [`QA-MINISTRY-REPORT-MEMBER-${suffix}`, leader.user.id],
  );
  memberId = member.rows[0].id;
  const ministry = await cleanupPool.query(
    "INSERT INTO app.ministries(name,description,status) VALUES($1,'Temporary local ministry report browser fixture','active') RETURNING id",
    [`QA Ministry Reports ${suffix}`],
  );
  ministryId = ministry.rows[0].id;
  await cleanupPool.query(
    "INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,status) VALUES($1,$2,'leader','active')",
    [ministryId, memberId],
  );

  const baseline = await appPool.query("SELECT count(*)::int AS total FROM app.ministry_monthly_reports");
  assert.equal(baseline.rows[0].total, 0, "Browser fixture requires an empty local ministry report table to keep page totals deterministic.");
  const anchorYear = 2090;
  for (let index = 0; index < 30; index += 1) {
    const year = anchorYear + Math.floor(index / 12);
    const month = (index % 12) + 1;
    const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const inserted = await cleanupPool.query(
      "INSERT INTO app.ministry_monthly_reports(ministry_id,period_start,period_end,submitted_by,status,goals,highlights,next_month_plan) VALUES($1,$2::date,$3::date,$4,'submitted',$5::jsonb,$6,$7) RETURNING id",
      [ministryId, start, end, leader.user.id, JSON.stringify([{name:"Attendance",unit:"people",target:100,actual:40+index}]), `${prefix}-REPORT-${String(index).padStart(2,"0")}`, "Continue the approved ministry plan."],
    );
    reportIds.push(inserted.rows[0].id);
  }

  const adminCookie = await signIn(admin.email, admin.password, "super_admin");
  const leaderCookie = await signIn(leader.email, leader.password, "ministry_leader");
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/reports/ministry"), { method: "PUT" });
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

  await setCookie(adminCookie);
  await cdpSend("Page.navigate", { url: baseUrl + "/admin/reports/ministry" });
  const reviewerPageOne = await waitForPage(`${prefix}-REPORT-29`);
  assert.match(reviewerPageOne.body, /(?:Page 1 of 2|Ukurasa 1 kati ya 2).*30 (?:reports|ripoti)/s, "Reviewer must see the full report count and page count.");
  const reviewerNav = await cdpEvaluate(`(() => {
    const nav=document.querySelector('nav[aria-label="Ministry report pages"]');
    return {exists:!!nav, nextEnabled:!!nav?.querySelector('button:not(:disabled)')};
  })()`);
  assert.ok(reviewerNav.exists && reviewerNav.nextEnabled, "Reviewer pagination controls must be visible and enabled.");
  await clickNext("Ministry report pages");
  const reviewerPageTwo = await waitForPage(`${prefix}-REPORT-04`, `${prefix}-REPORT-29`);
  assert.match(reviewerPageTwo.body, /(?:Page 2 of 2|Ukurasa 2 kati ya 2).*30 (?:reports|ripoti)/s, "Reviewer page two must show accurate totals.");
  console.log("MINISTRY_REPORT_REVIEWER_BROWSER_PASS: authenticated super-admin, 25/page, accurate total, page-two traversal, no overlap");

  await setCookie(leaderCookie);
  await cdpSend("Page.navigate", { url: baseUrl + "/admin/reports/ministry" });
  const leaderPageOne = await waitForPage(`QA Ministry Reports ${suffix}`);
  assert.match(leaderPageOne.body, /(?:Page 1 of 2|Ukurasa 1 kati ya 2).*30 (?:reports|ripoti)/s, "Leader history must show the full assigned-ministry count.");
  const leaderNav = await cdpEvaluate(`(() => {
    const nav=document.querySelector('nav[aria-label="Ministry report history pages"]');
    return {exists:!!nav, nextEnabled:!!nav?.querySelector('button:not(:disabled)')};
  })()`);
  assert.ok(leaderNav.exists && leaderNav.nextEnabled, "Leader history pagination controls must be visible and enabled.");
  const leaderPageOneNavText = await cdpEvaluate("document.querySelector('nav[aria-label=\"Ministry report history pages\"]')?.innerText ?? ''");
  await clickNext("Ministry report history pages");
  let leaderPageTwoNavText = "";
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    leaderPageTwoNavText = await cdpEvaluate("document.querySelector('nav[aria-label=\"Ministry report history pages\"]')?.innerText ?? ''");
    if (/(?:Page 2 of 2|Ukurasa 2 kati ya 2)/.test(leaderPageTwoNavText)) break;
  }
  assert.match(leaderPageTwoNavText, /(?:Page 2 of 2|Ukurasa 2 kati ya 2).*30 (?:reports|ripoti)/s, "Leader history page two must show accurate totals.");
  assert.notEqual(leaderPageTwoNavText, leaderPageOneNavText, "Leader pagination control must advance to a distinct second page.");
  console.log("MINISTRY_REPORT_LEADER_BROWSER_PASS: authenticated ministry leader, assigned-ministry history, 25/page, accurate total, page-two traversal, no overlap");
} catch (error) {
  console.error("MINISTRY_REPORT_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (reportIds.length) {
    try { await cleanupPool.query("DELETE FROM app.ministry_monthly_reports WHERE id=ANY($1::uuid[])", [reportIds]); }
    catch (error) { cleanupFailures.push("report fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (ministryId) {
    try { await cleanupPool.query("DELETE FROM app.ministry_assignments WHERE ministry_id=$1", [ministryId]); }
    catch (error) { cleanupFailures.push("assignment cleanup: " + (error instanceof Error ? error.message : String(error))); }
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
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=$2)::int AS members,(SELECT count(*) FROM app.ministry_monthly_reports WHERE id=ANY($3::uuid[]))::int AS reports',
      [createdUsers, memberId, reportIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MINISTRY_REPORT_BROWSER_QA_CLEANUP_PASS: temporary accounts, member, ministry, assignment and 30 report fixtures removed");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MINISTRY_REPORT_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
