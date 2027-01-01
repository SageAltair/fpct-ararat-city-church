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
    throw new Error(`Refusing finance browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-FINANCE-BROWSER-${suffix}`;
const createdUsers = [];
const givingIds = [];
const expenseIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createAdmin() {
  const email = `qa-finance-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: "Temporary finance pagination browser QA admin",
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
  return { userId: user.id, email, password };
}

async function signIn(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `Better Auth sign-in failed: HTTP ${response.status}`);
  const cookie = response.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(cookie, "Better Auth did not issue a local session cookie.");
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

async function waitForPage(givingPage, expensePage, givingPages, expensePages) {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    const givingEnglish = `Giving: page ${givingPage} of ${givingPages}`;
    const expenseEnglish = `Expenses: page ${expensePage} of ${expensePages}`;
    const givingSwahili = `Michango: ukurasa ${givingPage} kati ya ${givingPages}`;
    const expenseSwahili = `Matumizi: ukurasa ${expensePage} kati ya ${expensePages}`;
    if (state.path === "/admin/finance" &&
        (state.body.includes(givingEnglish) || state.body.includes(givingSwahili)) &&
        (state.body.includes(expenseEnglish) || state.body.includes(expenseSwahili))) return state;
  }
  throw new Error(`Finance browser state did not render. Path: ${state.path}; search: ${state.search}; body: ${state.body.slice(-1800)}`);
}

async function readGivingRows() {
  return cdpEvaluate(`Array.from(document.querySelectorAll('tbody tr')).filter(row=>row.innerText.includes(${JSON.stringify(prefix)})).map(row=>row.innerText.trim())`);
}
async function readExpenseRows() {
  return cdpEvaluate(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Expense register|Daftari la matumizi/.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).filter(row=>row.innerText.includes(${JSON.stringify(prefix)})).map(row=>row.innerText.trim())`);
}
async function nextHref(label) {
  return cdpEvaluate(`document.querySelector('nav[aria-label="${label}"] a[rel="next"]')?.href ?? null`);
}
function assertPageHref(raw, givingPage, expensePage) {
  assert.ok(raw, "Expected a Next link for the current finance page.");
  const url = new URL(raw);
  assert.equal(url.pathname, "/admin/finance", "Finance pagination must retain the finance workspace route.");
  assert.equal(url.searchParams.get("givingPage"), String(givingPage));
  assert.equal(url.searchParams.get("expensePage"), String(expensePage));
  return raw;
}

async function verifyAdminResponsiveRoutes() {
  const routes = ["/admin", "/admin/members", "/admin/visitors", "/admin/attendance", "/admin/finance", "/admin/communication", "/admin/content", "/admin/ministries", "/admin/care", "/admin/requests", "/admin/reports", "/admin/audit", "/admin/operations/alerts", "/admin/settings", "/admin/automation", "/admin/attendance/reports", "/admin/attendance/import", "/admin/visitors/import", "/admin/members/import", "/admin/ministries/import", "/admin/content/import", "/admin/content/resources", "/admin/content/articles", "/admin/content/events", "/admin/finance/audit", "/admin/finance/import-giving", "/admin/finance/import-expenses", "/admin/reports/ministry"];
  const detailRecords = await appPool.query("SELECT 'visitor'::text AS kind,id::text FROM (SELECT id FROM app.visitors LIMIT 1) v UNION ALL SELECT 'attendance',id::text FROM (SELECT id FROM app.attendance_sessions LIMIT 1) a UNION ALL SELECT 'ministry',id::text FROM (SELECT id FROM app.ministries LIMIT 1) m UNION ALL SELECT 'event',id::text FROM (SELECT id FROM app.church_events LIMIT 1) e");
  const detailPaths = detailRecords.rows.map(record => ({visitor:`/admin/visitors/${record.id}`,attendance:`/admin/attendance/${record.id}`,ministry:`/admin/ministries/${record.id}`,event:`/admin/content/events/${record.id}`}[record.kind]));
  assert.equal(detailPaths.length, 4, "Four representative existing dynamic detail records are required for read-only responsive QA.");
  routes.push(...detailPaths);
  let checks = 0;
  for (const path of routes) {
    await cdpSend("Page.navigate", { url: baseUrl + path });
    let state = { path: "", body: "" };
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await delay(200);
      state = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
      if (state.path === path && state.body.trim().length > 30) break;
    }
    assert.equal(state.path, path, 'Admin route did not remain authenticated: ' + path + '; body=' + state.body.slice(0,300));
    assert.ok(state.body.trim().length > 30, 'Admin route rendered no useful content: ' + path);
    for (const width of [320, 375, 768, 1280]) {
      await cdpSend("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await delay(100);
      const metrics = await cdpEvaluate("(()=>({width:innerWidth,client:document.documentElement.clientWidth,root:document.documentElement.scrollWidth,body:document.body.scrollWidth}))()");
      assert.ok(metrics.root <= metrics.client + 1 && metrics.body <= metrics.client + 1, 'Admin horizontal overflow at ' + width + 'px on ' + path + ': ' + JSON.stringify(metrics));
      checks += 1;
    }
  }
  await cdpSend("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  console.log('ADMIN_AUTHENTICATED_RESPONSIVE_BROWSER_PASS: ' + routes.length + ' routes x 4 widths = ' + checks + ' checks, including four existing dynamic detail routes');
}

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    cleanupPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const [fundResult, categoryResult] = await Promise.all([
    cleanupPool.query("SELECT id FROM app.giving_funds WHERE is_active=true ORDER BY fund_code LIMIT 1"),
    cleanupPool.query("SELECT id FROM app.expense_categories WHERE is_active=true ORDER BY category_code LIMIT 1"),
  ]);
  assert.ok(fundResult.rowCount, "An active giving fund is required.");
  assert.ok(categoryResult.rowCount, "An active expense category is required.");
  const fundId = fundResult.rows[0].id;
  const categoryId = categoryResult.rows[0].id;
  const [givingBaseline, expenseBaseline] = await Promise.all([
    appPool.query("SELECT count(*)::int AS total FROM app.giving_records"),
    appPool.query("SELECT count(*)::int AS total FROM app.expenses"),
  ]);

  const admin = await createAdmin();
  const fixtureDate = "2999-12-31";
  const fixtureTimestamp = "2999-12-31T00:00:00.000Z";
  for (let index = 0; index < 60; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.giving_records(fund_id,donor_name,amount,payment_method,payment_status,received_on,recorded_by,created_at) VALUES($1,$2,$3,'cash','recorded',$4::date,$5,$6::timestamptz + ($7::int * interval '1 second')) RETURNING id",
      [fundId, `${prefix} donor ${String(index).padStart(2,"0")}`, 1000 + index, fixtureDate, admin.userId, fixtureTimestamp, index],
    );
    givingIds.push(inserted.rows[0].id);
  }
  for (let index = 0; index < 60; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.expenses(category_id,title,vendor_name,amount,incurred_on,status,submitted_by,created_at) VALUES($1,$2,$3,$4,$5::date,'submitted',$6,$7::timestamptz + ($8::int * interval '1 second')) RETURNING id",
      [categoryId, `${prefix} expense ${String(index).padStart(2,"0")}`, prefix, 2000 + index, fixtureDate, admin.userId, fixtureTimestamp, index],
    );
    expenseIds.push(inserted.rows[0].id);
  }

  const [givingTotalResult, expenseTotalResult] = await Promise.all([
    appPool.query("SELECT count(*)::int AS total FROM app.giving_records"),
    appPool.query("SELECT count(*)::int AS total FROM app.expenses"),
  ]);
  const givingTotal = givingTotalResult.rows[0].total;
  const expenseTotal = expenseTotalResult.rows[0].total;
  const givingPages = Math.max(1, Math.ceil(givingTotal / 25));
  const expensePages = Math.max(1, Math.ceil(expenseTotal / 25));
  assert.equal(givingTotal, givingBaseline.rows[0].total + 60);
  assert.equal(expenseTotal, expenseBaseline.rows[0].total + 60);

  const cookie = await signIn(admin.email, admin.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/finance"), { method: "PUT" });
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

  await verifyAdminResponsiveRoutes();

  await cdpSend("Page.navigate", { url: `${baseUrl}/admin/finance?givingPage=1&expensePage=1` });
  await waitForPage(1, 1, givingPages, expensePages);
  const givingOne = await readGivingRows();
  const expensesOne = await readExpenseRows();
  assert.equal(givingOne.length, 25, "Giving page one must render 25 QA rows.");
  assert.equal(expensesOne.length, 25, "Expense page one must render 25 QA rows.");
  assert.ok(givingOne.every(row => row.includes(prefix)));
  assert.ok(expensesOne.every(row => row.includes(prefix)));
  const givingOneNext = assertPageHref(await nextHref("Giving pages"), 2, 1);
  assertPageHref(await nextHref("Expense pages"), 1, 2);

  await cdpSend("Page.navigate", { url: givingOneNext });
  await waitForPage(2, 1, givingPages, expensePages);
  const givingTwo = await readGivingRows();
  const expensesStillOne = await readExpenseRows();
  assert.equal(givingTwo.length, 25);
  assert.equal(expensesStillOne.length, 25);
  assert.ok(givingTwo.every(row => !givingOne.includes(row)), "Giving page one and page two must not overlap.");
  assert.deepEqual(expensesStillOne, expensesOne, "Changing giving page must preserve expense page one.");
  assertPageHref(await nextHref("Giving pages"), 3, 1);
  const expenseTwoNext = assertPageHref(await nextHref("Expense pages"), 2, 2);

  await cdpSend("Page.navigate", { url: expenseTwoNext });
  await waitForPage(2, 2, givingPages, expensePages);
  const givingStillTwo = await readGivingRows();
  const expensesTwo = await readExpenseRows();
  assert.deepEqual(givingStillTwo, givingTwo, "Changing expense page must preserve giving page two.");
  assert.equal(expensesTwo.length, 25);
  assert.ok(expensesTwo.every(row => !expensesOne.includes(row)), "Expense page one and page two must not overlap.");
  const givingThreeNext = assertPageHref(await nextHref("Giving pages"), 3, 2);
  assertPageHref(await nextHref("Expense pages"), 2, 3);

  await cdpSend("Page.navigate", { url: givingThreeNext });
  await waitForPage(3, 2, givingPages, expensePages);
  const givingThree = await readGivingRows();
  const expensesStillTwo = await readExpenseRows();
  assert.equal(givingThree.length, 10, "Giving page three must render the remaining ten QA rows.");
  assert.ok(givingThree.every(row => !givingOne.includes(row) && !givingTwo.includes(row)), "Giving page three must not overlap earlier pages.");
  assert.deepEqual(expensesStillTwo, expensesTwo, "Changing giving page must preserve expense page two.");
  const expenseThreeHref = assertPageHref(await nextHref("Expense pages"), 3, 3);

  await cdpSend("Page.navigate", { url: expenseThreeHref });
  await waitForPage(3, 3, givingPages, expensePages);
  const givingStillThree = await readGivingRows();
  const expensesThree = await readExpenseRows();
  assert.deepEqual(givingStillThree, givingThree, "Changing expense page must preserve giving page three.");
  assert.equal(expensesThree.length, 10, "Expense page three must render the remaining ten QA rows.");
  assert.ok(expensesThree.every(row => !expensesOne.includes(row) && !expensesTwo.includes(row)), "Expense page three must not overlap earlier pages.");
  assert.equal(new Set([...givingOne,...givingTwo,...givingThree]).size, 60, "Giving traversal must expose every fixture exactly once.");
  assert.equal(new Set([...expensesOne,...expensesTwo,...expensesThree]).size, 60, "Expense traversal must expose every fixture exactly once.");
  console.log("FINANCE_AUTHENTICATED_BROWSER_PASS: super-admin session, giving 25+25+10, expenses 25+25+10, accurate totals, independent page state, preserved query parameters, no overlap");
} catch (error) {
  console.error("FINANCE_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (givingIds.length) {
    try { await cleanupPool.query("DELETE FROM app.giving_records WHERE id=ANY($1::uuid[])", [givingIds]); }
    catch (error) { cleanupFailures.push("giving fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (expenseIds.length) {
    try { await cleanupPool.query("DELETE FROM app.expenses WHERE id=ANY($1::uuid[])", [expenseIds]); }
    catch (error) { cleanupFailures.push("expense fixture cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of createdUsers.reverse()) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary account cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await cleanupPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.giving_records WHERE id=ANY($2::uuid[]))::int AS giving,(SELECT count(*) FROM app.expenses WHERE id=ANY($3::uuid[]))::int AS expenses',
      [createdUsers, givingIds, expenseIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("FINANCE_BROWSER_QA_CLEANUP_PASS: temporary super-admin, 60 giving records and 60 expense records removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("FINANCE_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
