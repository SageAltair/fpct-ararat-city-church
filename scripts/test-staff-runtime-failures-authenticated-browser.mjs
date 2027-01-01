import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: ".env.local", quiet: true });
const localHosts = new Set(["127.0.0.1", "::1", "localhost"]);
for (const [label, raw, role] of [["app", process.env.DATABASE_URL, "fpct_local_app"], ["migration", process.env.DATABASE_MIGRATION_URL, "fpct_local_migrator"]]) {
  if (!raw) throw new Error(`${label} database URL is missing.`);
  const url = new URL(raw);
  if (!localHosts.has(url.hostname) || url.pathname !== "/fpct_ararat_city_church_local" || decodeURIComponent(url.username) !== role) throw new Error(`Refusing staff failure QA: ${label} URL is not approved local-only database role.`);
}
const baseUrl = "http://localhost:3000";
const cdp = "http://127.0.0.1:9222";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const authContext = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const createdUsers = [];
let targetId;
let ws;
let seq = 0;
const pending = new Map();
const observed = [];
const failed = [];
const cleanupErrors = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function send(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails || result.result?.subtype === "error") throw new Error(result.result?.description ?? result.exceptionDetails?.text ?? "Browser evaluation failed");
  return result.result?.value;
}
async function waitFor(expression, description) {
  for (let i = 0; i < 80; i += 1) { const value = await evaluate(expression); if (value) return value; await delay(200); }
  throw new Error(`Timed out waiting for ${description}. Body: ${(await evaluate("document.body?.innerText ?? ''")).slice(-1800)}`);
}
async function go(path, marker) { await send("Page.navigate", { url: `${baseUrl}${path}` }); await waitFor(`location.pathname === ${JSON.stringify(path)} && document.body.innerText.includes(${JSON.stringify(marker)})`, marker); await delay(700); }
try {
  const [a, m] = await Promise.all([appPool.query("SELECT current_database() AS db,current_user AS role"), cleanupPool.query("SELECT current_database() AS db,current_user AS role")]);
  assert.deepEqual(a.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(m.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });
  const email = `qa-staff-failure-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await authContext.internalAdapter.createUser({ name: "Temporary staff failure QA admin", email, emailVerified: true, role: "super_admin" });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', ["super_admin", user.id]);
  await authContext.internalAdapter.createAccount({ accountId: user.id, providerId: "credential", userId: user.id, password: await authContext.password.hash(password) });
  const login = await fetch(`${baseUrl}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseUrl }, body: JSON.stringify({ email, password }) });
  assert.equal(login.status, 200);
  const rawCookie = login.headers.getSetCookie().find(value => value.startsWith("better-auth.session_token="));
  assert.ok(rawCookie, "Temporary admin session cookie missing");
  const cookie = rawCookie.split(";", 1)[0];
  const session = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie, origin: baseUrl } });
  assert.equal((await session.json())?.user?.role, "super_admin");

  const opened = await fetch(`${cdp}/json/new?${encodeURIComponent(`${baseUrl}/admin/communication`)}`, { method: "PUT" });
  assert.equal(opened.status, 200, "Local CDP browser unavailable");
  const target = await opened.json(); targetId = target.id;
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === "Fetch.requestPaused") {
      const request = message.params.request; const path = new URL(request.url).pathname;
      const key = `${request.method} ${path}`;
      const match = (request.method === "POST" && ["/api/announcements", "/api/email-campaigns", "/api/content/import", "/api/care/prayer"].includes(path));
      observed.push({ method: request.method, path, postData: request.postData ?? "" });
      if (match) {
        failed.push(key);
        ws.send(JSON.stringify({ id: ++seq, method: "Fetch.fulfillRequest", params: { requestId: message.params.requestId, responseCode: 503, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify({ error: "Synthetic local QA failure. Request intentionally not forwarded." })).toString("base64") } }));
      } else ws.send(JSON.stringify({ id: ++seq, method: "Fetch.continueRequest", params: { requestId: message.params.requestId } }));
      return;
    }
    if (!message.id || !pending.has(message.id)) return;
    const item = pending.get(message.id); pending.delete(message.id);
    if (message.error) item.reject(new Error(message.error.message)); else item.resolve(message.result);
  };
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "*://*/api/announcements", requestStage: "Request" }, { urlPattern: "*://*/api/email-campaigns", requestStage: "Request" }, { urlPattern: "*://*/api/content/import", requestStage: "Request" }, { urlPattern: "*://*/api/care/prayer", requestStage: "Request" }] });
  await send("Network.setCookie", { name: "better-auth.session_token", value: cookie.slice("better-auth.session_token=".length), url: baseUrl, httpOnly: true, secure: false, sameSite: "Lax" });

  await go("/admin/communication", "Tengeneza tangazo");
  await evaluate(`(() => { const f=document.querySelector('form'); const inputs=f.querySelectorAll('input'); const text=f.querySelectorAll('textarea'); const set=(el,v)=>{const p=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};set(inputs[0],${JSON.stringify(`QA announcement ${suffix}`)});set(text[0], 'Synthetic announcement failure test.');f.requestSubmit(); })()`);
  await waitFor("(() => { const el=document.querySelector('[role=alert]'); return !!el && el.innerText.includes('Synthetic local QA failure') && (el.getAttribute('aria-live') === 'assertive' || el.getAttribute('aria-live') === null); })()", "announcement save error alert");
  assert.ok(failed.includes("POST /api/announcements"));
  console.log("STAFF_RUNTIME_FAILURE_PASS: announcement save renders role=alert after intercepted 503");

  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>/Email drafts|Rasimu za barua pepe/i.test(b.innerText))?.click()");
  await waitFor("document.body.innerText.includes('Andaa kampeni ya barua pepe')", "email draft form");
  await evaluate(`(() => { const f=Array.from(document.querySelectorAll('form')).find(x=>x.querySelector('textarea')); const ins=f.querySelectorAll('input'); const ta=f.querySelector('textarea'); const set=(el,v)=>{const p=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};set(ins[0],${JSON.stringify(`QA email draft ${suffix}`)});if(ins[1])set(ins[1],'QA subject');set(ta,'Synthetic draft failure test. No email should be sent.');f.requestSubmit(); })()`);
  await waitFor("(() => { const el=document.querySelector('[role=alert]'); return !!el && el.innerText.includes('Synthetic local QA failure') && (el.getAttribute('aria-live') === 'assertive' || el.getAttribute('aria-live') === null); })()", "email draft save error alert");
  assert.ok(failed.includes("POST /api/email-campaigns"));
  console.log("STAFF_RUNTIME_FAILURE_PASS: email draft save renders role=alert after intercepted 503; no send endpoint enabled");

  await go("/admin/content/import", "Ingiza maudhui kwa CSV");
  await evaluate(`(() => { const input=document.querySelector('input[type=file]'); const file=new File(['record_type,title\\nevent,${`QA import ${suffix}`}'], 'qa-failure.csv',{type:'text/csv'}); const transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await waitFor("document.body.innerText.includes('rekodi zimesomwa')", "CSV file parsed in browser");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>/Kagua faili/i.test(b.innerText))?.click()");
  await waitFor("(() => { const el=document.querySelector('[role=alert]'); return !!el && el.innerText.includes('Synthetic local QA failure') && (el.getAttribute('aria-live') === 'assertive' || el.getAttribute('aria-live') === null); })()", "CSV validation request error alert");
  assert.ok(failed.includes("POST /api/content/import"));
  const importRequest = observed.find(x=>x.path==="/api/content/import" && x.method==="POST");
  assert.ok(importRequest?.postData && JSON.parse(importRequest.postData).commit === false, "CSV failure test must intercept validation-only request; commit must remain false");
  console.log("STAFF_RUNTIME_FAILURE_PASS: CSV validation failure renders role=alert; commit=false request intercepted before server");

  await go("/admin/care", "Malezi ya kichungaji");
  await evaluate(`(() => { const f=Array.from(document.querySelectorAll('form')).find(x=>x.querySelector('input[name=requesterName]')); const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};const setArea=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};set(f.querySelector('[name=requesterName]'),'QA Synthetic Requester');set(f.querySelector('[name=subject]'),'QA staff mutation ${suffix}');setArea(f.querySelector('[name=requestText]'),'Synthetic failure-injection request; must not be persisted.');f.requestSubmit(); })()`);
  await waitFor("(() => { const el=document.querySelector('[role=alert]'); return !!el && el.innerText.includes('Synthetic local QA failure') && (el.getAttribute('aria-live') === 'assertive' || el.getAttribute('aria-live') === null); })()", "pastoral-care staff mutation error alert");
  assert.ok(failed.includes("POST /api/care/prayer"));
  console.log("STAFF_RUNTIME_FAILURE_PASS: pastoral-care staff mutation renders role=alert after intercepted 503");

  for (const path of ["/api/announcements", "/api/email-campaigns", "/api/content/import", "/api/care/prayer"]) assert.equal(failed.filter(item=>item===`POST ${path}`).length, 1, `Expected exactly one intercepted request for ${path}`);
  assert.equal(observed.some(item=>item.path.includes("/send")), false, "No campaign send request may occur");
  console.log(JSON.stringify({ result: "STAFF_RUNTIME_FAILURE_BROWSER_PASS", intercepted: failed, campaignSendInvoked: false, csvCommit: false, serverWritesFromFailureRequests: false }, null, 2));
} catch (error) {
  console.error("STAFF_RUNTIME_FAILURE_BROWSER_FAIL:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) { try { await send("Fetch.disable"); } catch {} try { await send("Network.deleteCookies", { name: "better-auth.session_token", url: baseUrl }); } catch {} try { ws.close(); } catch {} }
  if (targetId) { try { await fetch(`${cdp}/json/close/${targetId}`); } catch {} }
  for (const id of createdUsers.reverse()) { try { await authContext.internalAdapter.deleteUser(id); } catch (error) { cleanupErrors.push(`user cleanup: ${error instanceof Error ? error.message : String(error)}`); } }
  try { const result = await cleanupPool.query('SELECT count(*)::int AS users FROM public."user" WHERE id=ANY($1::text[])', [createdUsers]); assert.equal(Number(result.rows[0].users), 0); console.log("STAFF_RUNTIME_FAILURE_QA_CLEANUP_PASS: temporary super-admin verified absent"); } catch (error) { cleanupErrors.push(`cleanup verification: ${error instanceof Error ? error.message : String(error)}`); }
  await appPool.end(); await cleanupPool.end(); await databasePool.end();
  if (cleanupErrors.length) { console.error("STAFF_RUNTIME_FAILURE_QA_CLEANUP_FAIL:", cleanupErrors.join("; ")); process.exitCode = 1; }
}
