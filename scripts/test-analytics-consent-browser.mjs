import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3105";
const cdpEndpoint = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9223";
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const response = await fetch(`${cdpEndpoint}/json/new?${baseUrl}/sw`, { method: "PUT" });
assert.ok(response.ok, `Chrome DevTools endpoint unavailable at ${cdpEndpoint}`);
const target = await response.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let sequence = 0;
let analyticsRequests = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Fetch.requestPaused") {
    if (message.params.request.url.includes("/api/engagement")) analyticsRequests++;
    ws.send(JSON.stringify({ id: ++sequence, method: "Fetch.failRequest", params: { requestId: message.params.requestId, errorReason: "Aborted" } }));
    return;
  }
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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};
await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.clearBrowserCookies");
await send("Fetch.enable", { patterns: [{ urlPattern: "*://*/api/engagement*", requestStage: "Request" }] });
await send("Page.navigate", { url: `${baseUrl}/sw` });
await delay(2200);
await evaluate('localStorage.removeItem("fpct.analytics.visitor.v1")');
await send("Page.reload");
await delay(2200);

const initial = await evaluate('(()=>({banner:!!document.querySelector(".privacy-consent-banner"),cookie:document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith("fpct-analytics-consent="))??null,token:localStorage.getItem("fpct.analytics.visitor.v1")}))()');
assert.equal(initial.banner, true, "first visit must show analytics choices");
assert.equal(initial.cookie, null, "first visit must not create an analytics choice");
assert.equal(initial.token, null, "first visit must not create a visitor identifier");
assert.equal(analyticsRequests, 0, "no analytics request may be sent before consent");

await evaluate('document.querySelector(".privacy-consent-decline").click()');
await delay(250);
const declined = await evaluate('(()=>({banner:!!document.querySelector(".privacy-consent-banner"),cookie:document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith("fpct-analytics-consent="))??null,token:localStorage.getItem("fpct.analytics.visitor.v1")}))()');
assert.equal(declined.banner, false);
assert.equal(declined.cookie, "fpct-analytics-consent=declined");
assert.equal(declined.token, null);
assert.equal(analyticsRequests, 0, "declining must not send analytics");

await evaluate('document.querySelector(".footer-privacy-choice").click()');
await delay(150);
const reopened = await evaluate('(()=>({banner:!!document.querySelector(".privacy-consent-banner"),cookie:document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith("fpct-analytics-consent="))??null}))()');
assert.equal(reopened.banner, true, "footer privacy control must reopen choices");
assert.equal(reopened.cookie, "fpct-analytics-consent=pending", "analytics must pause while choices are reopened");

await evaluate('document.querySelector(".privacy-consent-accept").click()');
await delay(600);
const accepted = await evaluate('(()=>({banner:!!document.querySelector(".privacy-consent-banner"),cookie:document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith("fpct-analytics-consent="))??null,token:localStorage.getItem("fpct.analytics.visitor.v1")}))()');
assert.equal(accepted.banner, false);
assert.equal(accepted.cookie, "fpct-analytics-consent=accepted");
assert.ok(accepted.token, "visitor identifier may be created only after acceptance");
assert.ok(analyticsRequests > 0, "accepted analytics should resume; requests are intercepted to prevent test writes");

await evaluate('document.querySelector(".footer-privacy-choice").click()');
await delay(150);
const withdrawn = await evaluate('(()=>({banner:!!document.querySelector(".privacy-consent-banner"),cookie:document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith("fpct-analytics-consent="))??null,token:localStorage.getItem("fpct.analytics.visitor.v1")}))()');
assert.equal(withdrawn.banner, true);
assert.equal(withdrawn.cookie, "fpct-analytics-consent=pending");
assert.equal(withdrawn.token, null, "reopening choices must immediately remove the analytics identifier");

console.log(JSON.stringify({ initial, declined, reopened, accepted, withdrawn, analyticsRequestsBlocked: analyticsRequests, result: "ANALYTICS_CONSENT_BROWSER_PASS" }, null, 2));
ws.close();
