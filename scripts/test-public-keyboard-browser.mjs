import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3104";
const cdpEndpoint = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const targetResponse = await fetch(`${cdpEndpoint}/json/new?${baseUrl}/sw`, { method: "PUT" });
assert.ok(targetResponse.ok, `CDP endpoint unavailable at ${cdpEndpoint}`);
const target = await targetResponse.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let sequence = 0;
const pending = new Map();
ws.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.method === "Fetch.requestPaused") {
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
const evaluate = async expression => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.result.subtype === "error" || result.exceptionDetails) throw new Error(result.result.description ?? result.exceptionDetails.text);
  return result.result.value;
};
const key = async (name, code, vk) => {
  const params = { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk };
  if (name === "Enter") { params.text = "\r"; params.unmodifiedText = "\r"; }
  await send("Input.dispatchKeyEvent", params);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk });
};
await send("Page.enable");
await send("Runtime.enable");
await send("Fetch.enable", { patterns: [{ urlPattern: "*://*/api/engagement*", requestStage: "Request" }] });
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
const paths = ["/sw", "/sw/about", "/sw/ministries", "/sw/church-life", "/sw/resources", "/en", "/en/about", "/en/ministries", "/en/church-life", "/en/resources"];
const failures = [];
const summaries = [];
for (const path of paths) {
  await send("Page.navigate", { url: `${baseUrl}${path}` });
  await delay(1000);
  await evaluate('document.body.setAttribute("tabindex","-1");document.body.focus()');
  const expected = await evaluate(`(()=>{const selector="a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,audio[controls],video[controls],[tabindex]";return [...document.querySelectorAll(selector)].map((e,index)=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {index,tabIndex:e.tabIndex,visible:r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&!e.closest("[inert],[aria-hidden=true]"),name:(e.getAttribute("aria-label")||e.getAttribute("title")||e.querySelector("img")?.alt||e.innerText||e.textContent||"").trim().replace(/\\s+/g," ").slice(0,90)}}).filter(x=>x.visible&&x.tabIndex>=0)})()`);
  const visited = [];
  const routeFailures = [];
  const visitedIndices = new Set();
  for (let i = 0; i < expected.length + 3; i++) {
    await key("Tab", "Tab", 9);
    const item = await evaluate(`(()=>{const e=document.activeElement;if(!e||e===document.body||e===document.documentElement)return {body:true};const r=e.getBoundingClientRect(),s=getComputedStyle(e),all=[...document.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,audio[controls],video[controls],[tabindex]")];return {tag:e.tagName,id:e.id,href:e.getAttribute("href"),name:(e.getAttribute("aria-label")||e.getAttribute("title")||e.querySelector("img")?.alt||e.innerText||e.textContent||"").trim().replace(/\\s+/g," ").slice(0,90),visible:r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none",focusVisible:e.matches(":focus-visible"),outlineStyle:s.outlineStyle,outlineWidth:s.outlineWidth,boxShadow:s.boxShadow,index:all.indexOf(e)}})()`);
    if (item.body) break;
    if (visitedIndices.has(item.index)) break;
    visitedIndices.add(item.index);
    if (!item.visible) routeFailures.push({ step: i + 1, issue: "Focused element is not visible", item });
    if (!item.name) routeFailures.push({ step: i + 1, issue: "Focused element has no accessible name", item });
    if (!item.focusVisible || (item.outlineStyle === "none" && item.boxShadow === "none")) routeFailures.push({ step: i + 1, issue: "No visible keyboard focus indicator", item });
    visited.push(item);
  }
  if (!visited.length || visited[0].href !== "#main-content") routeFailures.push({ issue: "First Tab does not reach the skip link", first: visited[0] ?? null });
  const missing = expected.filter(x => !visitedIndices.has(x.index));
  if (missing.length) routeFailures.push({ issue: "Keyboard traversal skipped visible focusable elements", missing });
  failures.push(...routeFailures.map(f => ({ path, ...f })));
  summaries.push({ path, expectedFocusStops: expected.length, visitedFocusStops: visited.length, firstStop: visited[0]?.name, failures: routeFailures.length });
}

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${baseUrl}/sw` });
await delay(1500);
await evaluate('document.body.setAttribute("tabindex","-1");document.body.focus()');
await key("Tab", "Tab", 9);
await key("Tab", "Tab", 9);
await key("Tab", "Tab", 9);
const toggleBefore = await evaluate('({id:document.activeElement.id,expanded:document.activeElement.getAttribute("aria-expanded")})');
if (toggleBefore.id !== "public-menu-toggle") failures.push({ path: "/sw (mobile keyboard menu)", issue: "Tab sequence did not reach menu toggle", toggleBefore });
await key("Enter", "Enter", 13);
await delay(250);
const opened = await evaluate('document.getElementById("public-menu-toggle").getAttribute("aria-expanded")');
await key("Tab", "Tab", 9);
const navFocus = await evaluate('({id:document.activeElement.id,tag:document.activeElement.tagName,href:document.activeElement.getAttribute("href")})');
await key("Escape", "Escape", 27);
await delay(200);
const closed = await evaluate('({expanded:document.getElementById("public-menu-toggle").getAttribute("aria-expanded"),focusId:document.activeElement.id})');
const mobileMenu = { toggleBefore, opened, navFocus, closed };
if (opened !== "true" || navFocus.href !== "/sw" || closed.expanded !== "false" || closed.focusId !== "public-menu-toggle") {
  failures.push({ path: "/sw (mobile keyboard menu)", issue: "Keyboard open/navigation/Escape focus restoration failed", mobileMenu });
}
await evaluate('document.body.removeAttribute("tabindex")');
console.log(JSON.stringify({ pages: paths.length, totalFocusStops: summaries.reduce((n, x) => n + x.visitedFocusStops, 0), mobileMenu, failed: failures.length, summaries, failures, analyticsRequestsBlocked: true }, null, 2));
ws.close();
assert.equal(failures.length, 0, "Public keyboard traversal acceptance failed");
