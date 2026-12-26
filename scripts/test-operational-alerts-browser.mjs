import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://127.0.0.1:3104";
const cdpEndpoint = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const targetResponse = await fetch(`${cdpEndpoint}/json/new?${baseUrl}/admin/operations/alerts`, { method: "PUT" });
assert.ok(targetResponse.ok, `Chrome DevTools endpoint unavailable at ${cdpEndpoint}`);
const target = await targetResponse.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let sequence = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const entry = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) entry.reject(new Error(message.error.message));
  else entry.resolve(message.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.result.subtype === "error" || result.exceptionDetails) throw new Error(result.result.description ?? result.exceptionDetails.text);
  return result.result.value;
};
await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url: `${baseUrl}/admin/operations/alerts` });
await delay(1800);
const page = await evaluate('({path:location.pathname,title:document.title,loginForm:!!document.querySelector("form input[type=email]"),heading:document.querySelector("h1")?.innerText??""})');
assert.equal(page.path, "/login", "Unauthenticated users must be redirected away from the incident console");
assert.ok(page.loginForm, "The redirect must land on the real sign-in form");
const api = await evaluate('(async()=>{const r=await fetch("/api/admin/operational-alerts/00000000-0000-4000-8000-000000000001/resolve",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});return {status:r.status,body:await r.json()}})()');
assert.equal(api.status, 401, "Unauthenticated incident resolution must be rejected");
assert.match(api.body.error, /Authentication required/i);
console.log(JSON.stringify({ page, unauthenticatedResolution: api.status, checks: ["incident page redirects to sign-in", "real sign-in form rendered", "resolution API rejects unauthenticated request"] }, null, 2));
ws.close();
