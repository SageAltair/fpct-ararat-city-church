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
    throw new Error(`Refusing service-request browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-SERVICE-REQUEST-BROWSER-${suffix}`;
const userIds = [];
const memberIds = [];
const requestIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createAccount(role, label) {
  const email = `qa-service-request-${label}-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: `Temporary service request browser QA ${label}`,
    email,
    emailVerified: true,
    role,
  });
  userIds.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', [role, user.id]);
  await context.internalAdapter.createAccount({
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: await context.password.hash(password),
  });
  return { id: user.id, email, password };
}

async function signIn(email, password, expectedRole) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `Better Auth sign-in failed: HTTP ${response.status}`);
  const cookie = response.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(cookie);
  const pair = cookie.split(";", 1)[0];
  const session = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie: pair, origin: baseUrl } });
  assert.equal(session.status, 200);
  assert.equal((await session.json())?.user?.role, expectedRole);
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

async function waitForQueue(expectedCount, page, pages, requiredMarker) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    const countMatch = new RegExp(`\\b\\d+\\s*\\/\\s*${expectedCount}\\b`);
    const pageMatch = new RegExp(`(?:Page|Ukurasa) ${page} \\/ ${pages}`, "i");
    if (state.path === "/admin/requests" && countMatch.test(state.body) && pageMatch.test(state.body) && state.body.includes(requiredMarker)) return state;
  }
  throw new Error(`Service request queue did not render expected page. Path: ${state.path}; search: ${state.search}; ${state.body.slice(-1600)}`);
}

async function readRequestCards() {
  return cdpEvaluate(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
}

async function nextHref() {
  return cdpEvaluate("document.querySelector('nav a[rel=\"next\"]')?.href ?? null");
}

function assertNextUrl(raw, expectedPage) {
  assert.ok(raw, "Expected a Next link on the current request queue page.");
  const url = new URL(raw);
  assert.equal(url.pathname, "/admin/requests");
  assert.equal(url.searchParams.get("page"), String(expectedPage));
  assert.equal(url.searchParams.get("q"), prefix, "Search must survive pagination.");
  assert.equal(url.searchParams.get("status"), "");
  assert.equal(url.searchParams.get("type"), "");
  return raw;
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const admin = await createAccount("super_admin", "admin");
  const leader = await createAccount("ministry_leader", "leader");
  const pastor = await createAccount("pastor", "pastor");
  const memberOne = await createAccount("member", "member-one");
  const memberTwo = await createAccount("member", "member-two");
  for (const [index, account] of [memberOne, memberTwo].entries()) {
    const member = await cleanupPool.query(
      "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Browser QA','active') RETURNING id",
      [`QA-SERVICE-REQUEST-${suffix}-${index}`, account.id, `QA Member ${index + 1}`],
    );
    memberIds.push(member.rows[0].id);
  }

  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 45; index += 1) {
    const ownerIndex = index % 2;
    const assignedTo = index < 30 ? leader.id : index < 40 ? null : pastor.id;
    const confidentiality = index >= 40 ? "pastoral" : "standard";
    const group = index < 30 ? "ASSIGNED-STANDARD" : index < 40 ? "UNASSIGNED-STANDARD" : "PASTORAL-PRIVATE";
    const status = ["submitted", "under_review", "approved", "declined"][index % 4];
    const requestType = index % 2 === 0 ? "membership_letter" : "baptism";
    const inserted = await cleanupPool.query(
      `INSERT INTO app.service_requests
        (request_number,member_id,submitted_by,request_type,subject,details,confidentiality,status,assigned_to,staff_note,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz) RETURNING id`,
      [
        `${prefix}-${group}-${String(index).padStart(3,"0")}`,
        memberIds[ownerIndex],
        ownerIndex === 0 ? memberOne.id : memberTwo.id,
        requestType,
        `${prefix}-${group}-subject-${String(index).padStart(3,"0")}`,
        `Synthetic ${group} request details ${String(index).padStart(3,"0")}.`,
        confidentiality,
        status,
        assignedTo,
        `Synthetic staff note sentinel ${suffix}`,
        createdAt,
      ],
    );
    requestIds.push(inserted.rows[0].id);
  }

  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/requests"), { method: "PUT" });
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

  const adminCookie = await signIn(admin.email, admin.password, "super_admin");
  await setCookie(adminCookie);
  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/requests?page=1&q=${encodeURIComponent(prefix)}&status=&type=` });
  await waitForQueue(45, 1, 2, `${prefix}-ASSIGNED-STANDARD`);
  const adminCardsOne = await readRequestCards();
  assert.equal(adminCardsOne.length, 25, "Super-admin queue page one must render 25 requests.");
  assert.ok(adminCardsOne.some(card => card.includes("PASTORAL-PRIVATE")), "Super-admin must see authorized pastoral requests.");
  const adminNext = assertNextUrl(await nextHref(), 2);
  await cdpSend("Page.navigate", { url: adminNext });
  await waitForQueue(45, 2, 2, `${prefix}-UNASSIGNED-STANDARD`);
  const adminCardsTwo = await readRequestCards();
  assert.equal(adminCardsTwo.length, 20, "Super-admin queue page two must render the remaining 20 requests.");
  assert.ok(adminCardsTwo.some(card => card.includes("PASTORAL-PRIVATE")));
  assert.ok(adminCardsTwo.every(card => !adminCardsOne.includes(card)), "Super-admin queue pages must not overlap.");
  assert.equal(new Set([...adminCardsOne,...adminCardsTwo]).size, 45, "Super-admin must see all 45 fixtures exactly once.");
  console.log("SERVICE_REQUEST_SUPER_ADMIN_BROWSER_PASS: authenticated full queue, pastoral visibility, 25+20 traversal, filter-preserving navigation, no overlap");

  const leaderCookie = await signIn(leader.email, leader.password, "ministry_leader");
  await setCookie(leaderCookie);
  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/requests?page=1&q=${encodeURIComponent(prefix)}&status=&type=` });
  const leaderPageOne = await waitForQueue(30, 1, 2, `${prefix}-ASSIGNED-STANDARD`);
  const leaderCardsOne = await readRequestCards();
  assert.equal(leaderCardsOne.length, 25, "Assigned leader queue page one must render 25 requests.");
  assert.ok(leaderCardsOne.every(card => card.includes("ASSIGNED-STANDARD")), "Leader may see only assigned standard requests.");
  assert.ok(leaderCardsOne.every(card => !card.includes("PASTORAL-PRIVATE") && !card.includes("UNASSIGNED-STANDARD")));
  assert.ok(!leaderPageOne.body.includes(`Synthetic pastoral details sentinel ${suffix}`));
  const leaderNext = assertNextUrl(await nextHref(), 2);
  await cdpSend("Page.navigate", { url: leaderNext });
  const leaderPageTwo = await waitForQueue(30, 2, 2, `${prefix}-ASSIGNED-STANDARD`);
  const leaderCardsTwo = await readRequestCards();
  assert.equal(leaderCardsTwo.length, 5, "Assigned leader queue page two must render the remaining five requests.");
  assert.ok(leaderCardsTwo.every(card => card.includes("ASSIGNED-STANDARD")));
  assert.ok(leaderCardsTwo.every(card => !card.includes("PASTORAL-PRIVATE") && !card.includes("UNASSIGNED-STANDARD")));
  assert.ok(leaderCardsTwo.every(card => !leaderCardsOne.includes(card)), "Assigned leader pages must not overlap.");
  assert.equal(new Set([...leaderCardsOne,...leaderCardsTwo]).size, 30, "Leader must see all 30 assigned standard fixtures exactly once.");
  assert.ok(!leaderPageTwo.body.includes(`Synthetic staff note sentinel ${suffix}`), "Internal staff note must not appear as member-visible body text.");
  console.log("SERVICE_REQUEST_LEADER_BROWSER_PASS: assigned-only 25+5 traversal, no pastoral or unassigned records, no overlap");

  const memberCookie = await signIn(memberOne.email, memberOne.password, "member");
  await setCookie(memberCookie);
  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/requests?page=1&q=${encodeURIComponent(prefix)}&status=&type=` });
  let memberState = { path: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    memberState = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
    if (memberState.path !== "/admin/requests") break;
  }
  assert.notEqual(memberState.path, "/admin/requests", "A normal member must not access the staff review queue.");
  assert.ok(!memberState.body.includes(prefix), "A normal member must not see staff queue fixtures.");
  console.log("SERVICE_REQUEST_MEMBER_ACCESS_DENIED_PASS: member session redirected away from staff queue");
} catch (error) {
  console.error("SERVICE_REQUEST_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (requestIds.length) {
    try { await cleanupPool.query("DELETE FROM app.service_requests WHERE id=ANY($1::uuid[])", [requestIds]); }
    catch (error) { cleanupFailures.push("request fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberIds.length) {
    try { await cleanupPool.query("DELETE FROM app.members WHERE id=ANY($1::uuid[])", [memberIds]); }
    catch (error) { cleanupFailures.push("member fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of userIds.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.service_requests WHERE id=ANY($3::uuid[]))::int AS requests',
      [userIds, memberIds, requestIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("SERVICE_REQUEST_BROWSER_QA_CLEANUP_PASS: 45 requests, two member profiles and five temporary users removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("SERVICE_REQUEST_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
