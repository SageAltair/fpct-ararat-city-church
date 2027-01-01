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
    throw new Error(`Refusing member history browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-MEMBER-HISTORY-BROWSER-${suffix}`;
const userIds = [];
const memberIds = [];
const requestIds = [];
const prayerIds = [];
const sessionIds = [];
const attendanceIds = [];
const notificationIds = [];
const eventIds = [];
const registrationIds = [];
let browserTargetId = null;
let ws = null;
let cdpSequence = 0;
const cdpPending = new Map();
const cleanupFailures = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createMember() {
  const email = `qa-member-history-browser-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await context.internalAdapter.createUser({
    name: "Temporary member history browser QA",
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
    "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status,preferred_locale) VALUES($1,$2,'QA Member','History','active','en') RETURNING id",
    [`QA-MEMBER-HISTORY-${suffix}`, user.id],
  );
  memberIds.push(member.rows[0].id);
  return { id: user.id, email, password, memberId: member.rows[0].id };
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

async function waitForRoute(path, page, totalPages, marker, extra = "") {
  let state = { path: "", search: "", body: "" };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await delay(250);
    state = await cdpEvaluate("({path:location.pathname,search:location.search,body:document.body?.innerText ?? ''})");
    const pagePattern = new RegExp(`(?:(?:Page|Ukurasa)\\s*)?${page} \\/ ${totalPages}`, "i");
    if (state.path === path && pagePattern.test(state.body) && state.body.includes(marker) && (!extra || state.body.includes(extra))) return state;
  }
  throw new Error(`Member history route ${path} page ${page} did not render. Search: ${state.search}; ${state.body.slice(-1400)}`);
}

async function readArticles(expression) {
  return cdpEvaluate(expression);
}

async function nextHref(label) {
  return cdpEvaluate(`document.querySelector('nav[aria-label="${label}"] a[rel="next"]')?.href ?? null`);
}

function assertPageUrl(raw, path, params) {
  assert.ok(raw, `Expected a Next link for ${path}.`);
  const url = new URL(raw);
  assert.equal(url.pathname, path);
  for (const [key, value] of Object.entries(params)) assert.equal(url.searchParams.get(key), String(value), `${key} must be preserved`);
  return raw;
}

async function verifyResponsiveRoute(path, totalPages, marker) {
  const route = new URL(path, baseUrl).pathname;
  await cdpSend("Page.navigate", { url: new URL(path, baseUrl).toString() });
  await waitForRoute(route, 1, totalPages, marker);
  for (const width of [320, 375, 768, 1280]) {
    await cdpSend("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await delay(120);
    const metrics = await cdpEvaluate("(()=>({width:innerWidth,client:document.documentElement.clientWidth,root:document.documentElement.scrollWidth,body:document.body.scrollWidth,articles:[...document.querySelectorAll('article')].map(a=>{const r=a.getBoundingClientRect();return {left:Math.round(r.left),right:Math.round(r.right)}}) }))()");
    assert.ok(metrics.root <= metrics.client + 1 && metrics.body <= metrics.client + 1, 'Horizontal overflow at '+width+'px on '+route+': '+JSON.stringify(metrics));
    assert.ok(metrics.articles.every(item => item.left >= -1 && item.right <= width + 1), 'Article escaped viewport at '+width+'px on '+route+': '+JSON.stringify(metrics));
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
  const createdAt = "2999-01-01T12:00:00.000Z";

  for (let index = 0; index < 60; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.service_requests(member_id,submitted_by,request_type,subject,details,confidentiality,status,staff_note,created_at) VALUES($1,$2,'membership_letter',$3,'Synthetic member service request details.','standard',$4,$5,$6::timestamptz + ($7::int * interval '1 second')) RETURNING id",
      [member.memberId, member.id, `${prefix} service request ${String(index).padStart(3,"0")}`, ["submitted","under_review","approved","declined"][index%4], `PRIVATE-STAFF-NOTE-${suffix}`, createdAt, index],
    );
    requestIds.push(inserted.rows[0].id);
  }

  for (let index = 0; index < 60; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.attendance_sessions(title,session_type,session_date,venue,status,created_at) VALUES($1,'sunday_service','2999-01-01','Member history QA venue','closed',$2::timestamptz) RETURNING id",
      [`${prefix} attendance ${String(index).padStart(3,"0")}`, createdAt],
    );
    sessionIds.push(inserted.rows[0].id);
    const record = await cleanupPool.query(
      "INSERT INTO app.attendance_records(session_id,member_id,check_in_method,checked_in_at) VALUES($1,$2,'manual',$3::timestamptz + ($4::int * interval '1 second')) RETURNING id",
      [sessionIds[index], member.memberId, createdAt, index],
    );
    attendanceIds.push(record.rows[0].id);
  }
  for (let index = 0; index < 2; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.attendance_sessions(title,session_type,session_date,venue,status,created_at) VALUES($1,'sunday_service','2999-01-01','Member history QA venue','cancelled',$2::timestamptz) RETURNING id",
      [`${prefix} cancelled attendance ${index}`, createdAt],
    );
    sessionIds.push(inserted.rows[0].id);
  }

  for (let index = 0; index < 45; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.prayer_requests(member_id,submitted_by,requester_name,subject,request_text,confidentiality,status,created_at) VALUES($1,$2,'QA Member History',$3,'Synthetic prayer request details for authenticated history pagination.','pastoral',$4,$5::timestamptz + ($6::int * interval '1 second')) RETURNING id",
      [member.memberId, member.id, `${prefix} prayer request ${String(index).padStart(3,"0")}`, ["open","praying","answered"][index%3], createdAt, index],
    );
    prayerIds.push(inserted.rows[0].id);
  }

  for (let index = 0; index < 60; index += 1) {
    const readAt = index % 2 === 0 ? null : "2999-01-01T13:00:00.000Z";
    const inserted = await cleanupPool.query(
      "INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,read_at,created_at) VALUES($1,$2,'Synthetic member notification body.',$3,'/member',$4::timestamptz,$5::timestamptz) RETURNING id",
      [member.id, `${prefix} notification ${String(index).padStart(3,"0")}`, ["general","announcement","event"][index%3], readAt, createdAt],
    );
    notificationIds.push(inserted.rows[0].id);
  }

  const baselineUpcoming = await appPool.query(
    "SELECT count(*)::int AS total FROM app.church_events WHERE status='published' AND starts_at>=now() AND registration_required=true",
  );
  for (let index = 0; index < 36; index += 1) {
    const included = index < 30;
    const status = included || index >= 32 ? "published" : "draft";
    const registrationRequired = included || index < 32;
    const startsAt = index >= 34 ? "2020-01-01T12:00:00.000Z" : "2999-01-01T12:00:00.000Z";
    const inserted = await cleanupPool.query(
      "INSERT INTO app.church_events(event_number,title,event_type,location,starts_at,registration_required,capacity,status,created_at) VALUES($1,$2,'general','Member history QA venue',$3::timestamptz,$4,100,$5,$6::timestamptz) RETURNING id",
      [`${prefix}-EVENT-${String(index).padStart(3,"0")}`, `${prefix} event ${String(index).padStart(3,"0")}`, startsAt, registrationRequired, status, createdAt],
    );
    eventIds.push(inserted.rows[0].id);
  }
  for (let index = 0; index < 30; index += 1) {
    const inserted = await cleanupPool.query(
      "INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email,status,registered_by,created_at) VALUES($1,$2,'QA Member History',NULL,NULL,$3,$4,$5::timestamptz) RETURNING id",
      [eventIds[index], member.memberId, ["registered","attended","cancelled"][index%3], member.id, createdAt],
    );
    registrationIds.push(inserted.rows[0].id);
  }

  const [serviceTotal, attendanceTotal, prayerTotal, notificationTotal, eventUpcomingTotal] = await Promise.all([
    appPool.query("SELECT count(*)::int AS total FROM app.service_requests WHERE submitted_by=$1", [member.id]),
    appPool.query("SELECT count(*)::int AS total FROM app.attendance_records WHERE member_id=$1 AND session_id IN (SELECT id FROM app.attendance_sessions WHERE status<>'cancelled')", [member.memberId]),
    appPool.query("SELECT count(*)::int AS total FROM app.prayer_requests WHERE submitted_by=$1", [member.id]),
    appPool.query("SELECT count(*)::int AS total FROM app.notifications WHERE recipient_user_id=$1", [member.id]),
    appPool.query("SELECT count(*)::int AS total FROM app.church_events WHERE status='published' AND starts_at>=now() AND registration_required=true"),
  ]);
  assert.equal(serviceTotal.rows[0].total, 60);
  assert.equal(attendanceTotal.rows[0].total, 60);
  assert.equal(prayerTotal.rows[0].total, 45);
  assert.equal(notificationTotal.rows[0].total, 60);
  assert.equal(eventUpcomingTotal.rows[0].total, baselineUpcoming.rows[0].total + 30);
  const upcomingPages = Math.ceil(eventUpcomingTotal.rows[0].total / 12);

  const cookie = await signIn(member.email, member.password);
  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/member"), { method: "PUT" });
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

  await verifyResponsiveRoute("/member/requests?page=1",3,`${prefix} service request`);
  await verifyResponsiveRoute("/member/attendance?page=1",3,`${prefix} attendance`);
  await verifyResponsiveRoute("/member/prayer?page=1",2,`${prefix} prayer request`);
  await verifyResponsiveRoute("/member/notifications?filter=all&page=1",3,`${prefix} notification`);
  await verifyResponsiveRoute("/member/events?upcomingPage=1&registrationPage=1",upcomingPages,`${prefix} event`);
  console.log("MEMBER_HISTORY_RESPONSIVE_BROWSER_PASS: five authenticated history routes at 320, 375, 768 and 1280px");

  await cdpSend("Page.navigate", { url: `${baseUrl}/member/requests?page=1` });
  await waitForRoute("/member/requests",1,3,`${prefix} service request`);
  const serviceOne = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(serviceOne.length,25);
  assert.ok(serviceOne.every(card=>!card.includes(`PRIVATE-STAFF-NOTE-${suffix}`)), "member UI must not expose internal staff notes");
  const serviceNext = assertPageUrl(await cdpEvaluate(`document.querySelector('nav a[href*="page=2"]')?.href ?? null`),"/member/requests",{page:2});
  await cdpSend("Page.navigate",{url:serviceNext});
  await waitForRoute("/member/requests",2,3,`${prefix} service request`);
  const serviceTwo = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(serviceTwo.length,25);
  assert.ok(serviceTwo.every(card=>!serviceOne.includes(card)));
  await cdpSend("Page.navigate",{url:`${baseUrl}/member/requests?page=3`});
  await waitForRoute("/member/requests",3,3,`${prefix} service request`);
  const serviceThree = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(serviceThree.length,10);
  assert.equal(new Set([...serviceOne,...serviceTwo,...serviceThree]).size,60);
  console.log("MEMBER_SERVICE_REQUEST_BROWSER_PASS: own requests 25+25+10, no overlap, staff-only notes excluded");

  await cdpSend("Page.navigate",{url:`${baseUrl}/member/attendance?page=1`});
  await waitForRoute("/member/attendance",1,3,`${prefix} attendance`);
  const attendanceOne = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(attendanceOne.length,25);
  const attendanceNext = assertPageUrl(await nextHref("Attendance pages"),"/member/attendance",{page:2});
  await cdpSend("Page.navigate",{url:attendanceNext});
  await waitForRoute("/member/attendance",2,3,`${prefix} attendance`);
  const attendanceTwo = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(attendanceTwo.length,25);
  assert.ok(attendanceTwo.every(card=>!attendanceOne.includes(card)));
  await cdpSend("Page.navigate",{url:`${baseUrl}/member/attendance?page=3`});
  await waitForRoute("/member/attendance",3,3,`${prefix} attendance`);
  const attendanceThree = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(attendanceThree.length,10);
  assert.equal(new Set([...attendanceOne,...attendanceTwo,...attendanceThree]).size,60);
  console.log("MEMBER_ATTENDANCE_BROWSER_PASS: own attendance 25+25+10, cancelled sessions excluded, no overlap");

  await cdpSend("Page.navigate",{url:`${baseUrl}/member/prayer?page=1`});
  await waitForRoute("/member/prayer",1,2,`${prefix} prayer request`);
  const prayerOne = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(prayerOne.length,25);
  const prayerNext = assertPageUrl(await nextHref("Prayer request pages"),"/member/prayer",{page:2});
  await cdpSend("Page.navigate",{url:prayerNext});
  await waitForRoute("/member/prayer",2,2,`${prefix} prayer request`);
  const prayerTwo = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(prayerTwo.length,20);
  assert.ok(prayerTwo.every(card=>!prayerOne.includes(card)));
  assert.equal(new Set([...prayerOne,...prayerTwo]).size,45);
  console.log("MEMBER_PRAYER_BROWSER_PASS: private own requests 25+20, no overlap");

  await cdpSend("Page.navigate",{url:`${baseUrl}/member/notifications?filter=all&page=1`});
  await waitForRoute("/member/notifications",1,3,`${prefix} notification`);
  const noticesOne = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(noticesOne.length,25);
  assert.ok((await cdpEvaluate("document.body.innerText")).includes("Unread (30)"));
  const noticeNext = assertPageUrl(await nextHref("Notification pages"),"/member/notifications",{filter:"all",page:2});
  await cdpSend("Page.navigate",{url:noticeNext});
  await waitForRoute("/member/notifications",2,3,`${prefix} notification`);
  const noticesTwo = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(noticesTwo.length,25);
  assert.ok(noticesTwo.every(card=>!noticesOne.includes(card)));
  await cdpSend("Page.navigate",{url:`${baseUrl}/member/notifications?filter=all&page=3`});
  await waitForRoute("/member/notifications",3,3,`${prefix} notification`);
  const noticesThree = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(noticesThree.length,10);
  assert.equal(new Set([...noticesOne,...noticesTwo,...noticesThree]).size,60);

  await cdpSend("Page.navigate",{url:`${baseUrl}/member/notifications?filter=unread&page=1`});
  await waitForRoute("/member/notifications",1,2,`${prefix} notification`);
  const unreadOne = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(unreadOne.length,25);
  const unreadNext = assertPageUrl(await nextHref("Notification pages"),"/member/notifications",{filter:"unread",page:2});
  await cdpSend("Page.navigate",{url:unreadNext});
  await waitForRoute("/member/notifications",2,2,`${prefix} notification`);
  const unreadTwo = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(unreadTwo.length,5);
  assert.ok(unreadTwo.every(card=>!unreadOne.includes(card)));

  await cdpSend("Page.navigate",{url:`${baseUrl}/member/notifications?filter=read&page=1`});
  await waitForRoute("/member/notifications",1,2,`${prefix} notification`);
  const readOne = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(readOne.length,25);
  const readNext = assertPageUrl(await nextHref("Notification pages"),"/member/notifications",{filter:"read",page:2});
  await cdpSend("Page.navigate",{url:readNext});
  await waitForRoute("/member/notifications",2,2,`${prefix} notification`);
  const readTwo = await readArticles(`Array.from(document.querySelectorAll('article')).filter(card=>card.innerText.includes(${JSON.stringify(prefix)})).map(card=>card.innerText.trim())`);
  assert.equal(readTwo.length,5);
  assert.ok(readTwo.every(card=>!readOne.includes(card)));
  assert.equal(new Set([...unreadOne,...unreadTwo,...readOne,...readTwo]).size,60);
  console.log("MEMBER_NOTIFICATION_BROWSER_PASS: all/unread/read filters, 25+25+10 and 25+5 traversals, unread badge, no overlap");

  await cdpSend("Page.navigate",{url:`${baseUrl}/member/events?upcomingPage=1&registrationPage=1`});
  await waitForRoute("/member/events",1,upcomingPages,`${prefix} event`);
  const eventsOne = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Upcoming events/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  const registrationsOne = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/My registration history/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  assert.equal(eventsOne.length,12);
  assert.equal(registrationsOne.length,12);
  const eventsNext = assertPageUrl(await nextHref("Upcoming event pages"),"/member/events",{upcomingPage:2,registrationPage:1});
  await cdpSend("Page.navigate",{url:eventsNext});
  await waitForRoute("/member/events",2,upcomingPages,`${prefix} event`);
  const eventsTwo = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Upcoming events/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  const registrationsStillOne = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/My registration history/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  assert.equal(eventsTwo.length,12);
  assert.ok(eventsTwo.every(card=>!eventsOne.includes(card)));
  assert.deepEqual(registrationsStillOne,registrationsOne);
  const registrationsNext = assertPageUrl(await nextHref("Registration history pages"),"/member/events",{upcomingPage:2,registrationPage:2});
  await cdpSend("Page.navigate",{url:registrationsNext});
  await waitForRoute("/member/events",2,upcomingPages,`${prefix} event`);
  const eventsStillTwo = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Upcoming events/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  const registrationsTwo = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/My registration history/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  assert.deepEqual(eventsStillTwo,eventsTwo);
  assert.equal(registrationsTwo.length,12);
  assert.ok(registrationsTwo.every(card=>!registrationsOne.includes(card)));
  const eventsThreeNext = assertPageUrl(await nextHref("Upcoming event pages"),"/member/events",{upcomingPage:3,registrationPage:2});
  await cdpSend("Page.navigate",{url:eventsThreeNext});
  await waitForRoute("/member/events",3,upcomingPages,`${prefix} event`);
  const eventsThree = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/Upcoming events/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  const registrationsStillTwo = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/My registration history/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  assert.equal(eventsThree.length,6);
  assert.ok(eventsThree.every(card=>!eventsOne.includes(card)&&!eventsTwo.includes(card)));
  assert.deepEqual(registrationsStillTwo,registrationsTwo);
  const registrationsThreeNext = assertPageUrl(await nextHref("Registration history pages"),"/member/events",{upcomingPage:3,registrationPage:3});
  await cdpSend("Page.navigate",{url:registrationsThreeNext});
  await waitForRoute("/member/events",3,upcomingPages,`${prefix} event`);
  const registrationsThree = await readArticles(`Array.from(Array.from(document.querySelectorAll('section')).find(section=>/My registration history/i.test(section.querySelector('h2')?.innerText ?? ''))?.querySelectorAll('article') ?? []).map(card=>card.textContent.trim()).filter(text=>text.includes(${JSON.stringify(prefix)}))`);
  assert.equal(registrationsThree.length,6);
  assert.ok(registrationsThree.every(card=>!registrationsOne.includes(card)&&!registrationsTwo.includes(card)));
  assert.equal(new Set([...eventsOne,...eventsTwo,...eventsThree]).size,30);
  assert.equal(new Set([...registrationsOne,...registrationsTwo,...registrationsThree]).size,30);
  console.log("MEMBER_EVENT_BROWSER_PASS: upcoming and registration histories independently paginated 12+12+6, query parameters preserved, no overlap");

  console.log("MEMBER_HISTORY_AUTHENTICATED_BROWSER_PASS: five member history areas verified under the member's own authenticated session; no update/cancel/register/mark-read actions invoked");
} catch (error) {
  console.error("MEMBER_HISTORY_AUTHENTICATED_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (registrationIds.length) {
    try { await cleanupPool.query("DELETE FROM app.event_registrations WHERE id=ANY($1::uuid[])", [registrationIds]); }
    catch (error) { cleanupFailures.push("event registration cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (eventIds.length) {
    try { await cleanupPool.query("DELETE FROM app.church_events WHERE id=ANY($1::uuid[])", [eventIds]); }
    catch (error) { cleanupFailures.push("event cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (notificationIds.length) {
    try { await cleanupPool.query("DELETE FROM app.notifications WHERE id=ANY($1::uuid[])", [notificationIds]); }
    catch (error) { cleanupFailures.push("notification cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (attendanceIds.length || sessionIds.length) {
    try {
      await cleanupPool.query("DELETE FROM app.attendance_records WHERE id=ANY($1::uuid[]) OR session_id=ANY($2::uuid[])", [attendanceIds,sessionIds]);
      await cleanupPool.query("DELETE FROM app.attendance_sessions WHERE id=ANY($1::uuid[])", [sessionIds]);
    } catch (error) { cleanupFailures.push("attendance cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (prayerIds.length) {
    try { await cleanupPool.query("DELETE FROM app.prayer_requests WHERE id=ANY($1::uuid[])", [prayerIds]); }
    catch (error) { cleanupFailures.push("prayer request cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (requestIds.length) {
    try { await cleanupPool.query("DELETE FROM app.service_requests WHERE id=ANY($1::uuid[])", [requestIds]); }
    catch (error) { cleanupFailures.push("service request cleanup: " + (error instanceof Error ? error.message : String(error))); }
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
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.service_requests WHERE id=ANY($3::uuid[]))::int AS requests,(SELECT count(*) FROM app.prayer_requests WHERE id=ANY($4::uuid[]))::int AS prayers,(SELECT count(*) FROM app.attendance_sessions WHERE id=ANY($5::uuid[]))::int AS sessions,(SELECT count(*) FROM app.attendance_records WHERE id=ANY($6::uuid[]))::int AS attendance,(SELECT count(*) FROM app.notifications WHERE id=ANY($7::uuid[]))::int AS notifications,(SELECT count(*) FROM app.church_events WHERE id=ANY($8::uuid[]))::int AS events,(SELECT count(*) FROM app.event_registrations WHERE id=ANY($9::uuid[]))::int AS registrations',
      [userIds,memberIds,requestIds,prayerIds,sessionIds,attendanceIds,notificationIds,eventIds,registrationIds],
    );
    if (Object.values(leftovers.rows[0]).some(value => Number(value) !== 0)) cleanupFailures.push("member history cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_HISTORY_BROWSER_QA_CLEANUP_PASS: one member, 60 service requests, 45 prayers, 62 attendance sessions/60 records, 60 notifications, 36 events and 30 registrations removed and verified absent");
  } catch (error) {
    cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_HISTORY_BROWSER_QA_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
