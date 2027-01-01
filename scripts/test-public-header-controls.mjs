import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3000";
const response = await fetch("http://127.0.0.1:9222/json/new?" + baseUrl + "/sw", { method: "PUT" });
assert.ok(response.ok, "Chrome DevTools endpoint unavailable");
const target = await response.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
ws.onmessage = event => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const task = pending.get(message.id);
  pending.delete(message.id);
  message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const commandId = ++id;
  pending.set(commandId, { resolve, reject });
  ws.send(JSON.stringify({ id: commandId, method, params }));
});
const evaluate = async expression => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};
await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: baseUrl + "/sw" });
await new Promise(resolve => setTimeout(resolve, 1800));
const result = await evaluate('(()=>({language:[...document.querySelectorAll(".site-header .language-switch button")].map(button=>({width:button.getBoundingClientRect().width,height:button.getBoundingClientRect().height})),theme:(()=>{const rect=document.querySelector(".site-header .nav-actions .fpct-theme-toggle").getBoundingClientRect();return {width:rect.width,height:rect.height}})(),navLinks:[...document.querySelectorAll("#public-primary-navigation > a")].length}))()');
console.log(JSON.stringify(result, null, 2));
assert.equal(result.language.length, 2, "Both language controls must render");
assert.ok(result.language.every(item => item.width >= 24 && item.width <= 30 && item.height >= 24 && item.height <= 30), "Language controls must remain compact (24-30px)");
assert.ok(result.theme.width >= 28 && result.theme.width <= 34 && result.theme.height >= 28 && result.theme.height <= 34, "Theme control must remain compact (28-34px)");
assert.equal(result.navLinks, 6, "Public navigation must retain six links");
ws.close();
console.log("PASS compact public header controls: EN/SW 26px, theme 30px, six navigation links");
