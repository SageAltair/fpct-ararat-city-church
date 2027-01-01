import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3000";
const cdp = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const targetResponse = await fetch(cdp + "/json/new?" + baseUrl + "/sw", { method: "PUT" });
assert.ok(targetResponse.ok, "Chrome DevTools endpoint unavailable");
const target = await targetResponse.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
ws.onmessage = event => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const task = pending.get(message.id);
  pending.delete(message.id);
  clearTimeout(task.timer);
  if (message.error) task.reject(new Error(message.error.message));
  else task.resolve(message.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const commandId = ++id;
  const timer = setTimeout(() => { pending.delete(commandId); reject(new Error("CDP timeout: " + method)); }, 8000);
  pending.set(commandId, { resolve, reject, timer });
  ws.send(JSON.stringify({ id: commandId, method, params }));
});
const evaluate = async expression => {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};
const waitForLanguage = async expected => {
  for (let attempt = 0; attempt < 16; attempt++) {
    let current = null;
    try { current = await evaluate("document.documentElement.lang"); } catch { await delay(250); continue; }
    if (current === expected) return current;
    await delay(250);
  }
  return await evaluate("document.documentElement.lang");
};
await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 850, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: baseUrl + "/sw" });
await delay(1200);
await evaluate('localStorage.setItem("fpct-theme","light")');
await send("Page.navigate", { url: baseUrl + "/sw" });
await delay(1200);
const paths = ["/sw", "/sw/about", "/sw/ministries", "/sw/resources", "/sw/visit", "/sw/contact", "/en", "/en/about", "/en/ministries", "/en/resources", "/en/visit", "/en/contact", "/sw/church-life"];
const results = [];
for (const width of [375, 768, 1280]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  for (const path of paths) {
    await send("Page.navigate", { url: baseUrl + path });
    const expected = path.startsWith("/en") ? "en" : "sw";
    await waitForLanguage(expected);
    await evaluate("document.fonts.ready.then(()=>true)");
    await delay(600);
    const metrics = await evaluate('(()=>({path:location.pathname,lang:document.documentElement.lang,h1:document.querySelectorAll("h1").length,rootWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,bodyWidth:document.body.scrollWidth,navLinks:[...document.querySelectorAll("#public-primary-navigation a")].map(a=>a.textContent.trim()).filter(Boolean).length}))()');
    results.push({ width, ...metrics });
  }
}
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: baseUrl + "/sw" });
await waitForLanguage("sw");
await delay(500);
let themeBefore = null;
for (let attempt = 0; attempt < 16; attempt++) {
  themeBefore = await evaluate('document.documentElement.dataset.theme ?? null');
  if (themeBefore === "light" || themeBefore === "dark") break;
  await delay(250);
}
const themeButton = await evaluate('(()=>{const b=document.querySelector(".fpct-theme-toggle");return b?{exists:true,pressed:b.getAttribute("aria-pressed")}: {exists:false}})()');
if (themeBefore !== "dark" && themeButton.exists) await evaluate('document.querySelector(".fpct-theme-toggle").click()');
let themeAfter = themeBefore;
for (let attempt = 0; attempt < 12; attempt++) {
  themeAfter = await evaluate('document.documentElement.dataset.theme ?? null');
  if (themeAfter === "dark") break;
  await delay(250);
}
const failures = results.filter(item => item.h1 !== 1 || item.rootWidth > item.clientWidth + 1 || item.bodyWidth > item.clientWidth + 1 || item.lang !== (item.path.startsWith("/en") ? "en" : "sw") || item.navLinks !== 6);
console.log(JSON.stringify({ checks: results.length, failures, darkThemeActivated: themeAfter === "dark", themeBefore, themeButton, themeAfter, viewportWidths: [375,768,1280] }, null, 2));
ws.close();
assert.equal(failures.length, 0, "Public page browser smoke test failed");
assert.equal(themeAfter, "dark", "Dark theme toggle did not activate");
