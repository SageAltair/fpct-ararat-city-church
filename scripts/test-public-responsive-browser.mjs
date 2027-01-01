import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3104";
const cdpEndpoint = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const response = await fetch(`${cdpEndpoint}/json/new?${baseUrl}/sw`, { method: "PUT" });
assert.ok(response.ok, `Chrome DevTools endpoint unavailable at ${cdpEndpoint}`);
const target = await response.json();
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
const waitForTheme = async expected => {
  for (let attempt = 0; attempt < 12; attempt++) {
    const current = await evaluate('document.documentElement?.dataset.theme ?? null');
    if (current === expected) return current;
    await delay(250);
  }
  return await evaluate('document.documentElement?.dataset.theme ?? null');
};
await send("Page.enable");
await send("Runtime.enable");
// Prevent analytics POSTs from writing test events into the local database.
await send("Fetch.enable", { patterns: [{ urlPattern: "*://*/api/engagement*", requestStage: "Request" }] });
await send("Page.navigate", { url: `${baseUrl}/sw` });
await delay(300);
const persistedTheme = await evaluate('localStorage.getItem("fpct-theme") === "dark" ? "dark" : "light"');
const startingTheme = await waitForTheme(persistedTheme);
if (startingTheme === "dark") {
  await evaluate('document.querySelector(".fpct-theme-toggle").click()');
  await waitForTheme("light");
}
assert.equal(await evaluate('document.documentElement?.dataset.theme ?? null'), "light", "Could not establish light-theme baseline");
const paths = ["/sw", "/sw/about", "/sw/ministries", "/sw/church-life", "/sw/resources", "/sw/visit", "/sw/contact", "/en/about", "/en/church-life"];
const lightWidths = [320, 375, 430, 640, 768, 1024, 1100, 1101, 1280];
const darkWidths = [320, 640, 768, 1024, 1280];
const failures = [];
let viewportChecks = 0;
async function checkViewport(width, path, theme) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${baseUrl}${path}` });
  await waitForTheme(theme);
  const metrics = await evaluate('(()=>{const nodes=[...document.querySelectorAll("body *")].map(e=>{const r=e.getBoundingClientRect();return {tag:e.tagName,id:e.id,classes:typeof e.className==="string"?e.className.slice(0,100):"",left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),client:e.clientWidth,scroll:e.scrollWidth}}).filter(x=>x.right>innerWidth+1||x.left< -1||x.scroll>x.client+1).sort((a,b)=>b.right-a.right).slice(0,8);return {width:innerWidth,client:document.documentElement.clientWidth,root:document.documentElement.scrollWidth,body:document.body.scrollWidth,theme:document.documentElement?.dataset.theme ?? null,offenders:nodes}})()');
  viewportChecks++;
  if (metrics.root > metrics.client + 1 || metrics.body > metrics.client + 1 || (theme === "dark" && metrics.theme !== "dark")) failures.push({ width, path, expectedTheme: theme, ...metrics });
}
for (const width of lightWidths) for (const path of paths) await checkViewport(width, path, "light");
// Restore desktop width because the theme toggle is hidden inside the collapsed mobile navigation.
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await delay(150);
await evaluate('document.querySelector(".fpct-theme-toggle").click()');
await waitForTheme("dark");
const themeState = await evaluate('document.documentElement?.dataset.theme ?? null');
assert.equal(themeState, "dark", "Theme toggle did not activate dark mode");
for (const width of darkWidths) for (const path of paths) await checkViewport(width, path, "dark");
await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${baseUrl}/sw` });
await delay(1000);
await evaluate('document.getElementById("public-menu-toggle").click()');
await delay(120);
const opened = await evaluate('(()=>{const b=document.getElementById("public-menu-toggle"),n=document.getElementById("public-primary-navigation"),r=b.getBoundingClientRect();return {state:b.getAttribute("aria-expanded"),display:getComputedStyle(n).display,buttonWidth:r.width,buttonHeight:r.height,linkHeight:n.querySelector("a").getBoundingClientRect().height,languageBackground:getComputedStyle(n.querySelector(".nav-actions")).backgroundColor,activeLanguageColor:getComputedStyle(n.querySelector(".language-switch button.active")).color,activeLanguageBackground:getComputedStyle(n.querySelector(".language-switch button.active")).backgroundColor}})()');
const languageTargets = await evaluate('(()=>[...document.querySelectorAll(".language-switch button")].map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})))()');
await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
await delay(120);
const closed = await evaluate('(()=>({state:document.getElementById("public-menu-toggle").getAttribute("aria-expanded"),focus:document.activeElement.id}))()');
const menu = { opened: opened.state === "true" && opened.display === "flex", closed: closed.state === "false" && closed.focus === "public-menu-toggle", buttonWidth: opened.buttonWidth, buttonHeight: opened.buttonHeight, linkHeight: opened.linkHeight, languageBackground: opened.languageBackground, activeLanguageColor: opened.activeLanguageColor, activeLanguageBackground: opened.activeLanguageBackground, languageTargets };
if (!menu.opened || !menu.closed || menu.buttonWidth < 44 || menu.buttonHeight < 44 || menu.linkHeight < 44 || languageTargets.some(target => target.width < 44 || target.height < 44) || menu.languageBackground !== "rgb(26, 41, 34)" || menu.activeLanguageColor !== "rgb(17, 27, 23)" || menu.activeLanguageBackground !== "rgb(212, 183, 126)") failures.push({ menu });
await evaluate('document.querySelector(".skip-link").focus()');
await delay(700);
const skip = await evaluate('(()=>{const a=document.querySelector(".skip-link");const r=a.getBoundingClientRect();return {exists:!!a,visible:r.top>=0&&r.top<100,text:a.textContent.trim()}})()');
if (!skip.exists || !skip.visible) failures.push({ skip });
await send("Emulation.setDeviceMetricsOverride", { width: 1101, height: 900, deviceScaleFactor: 1, mobile: false });
const desktop = await evaluate('(()=>({menuButton:getComputedStyle(document.getElementById("public-menu-toggle")).display,nav:getComputedStyle(document.getElementById("public-primary-navigation")).display}))()');
if (desktop.menuButton !== "none" || desktop.nav !== "flex") failures.push({ desktop });
console.log(JSON.stringify({ viewportChecks, failed: failures.length, failures, menu, skip, desktop, analyticsRequestsBlocked: true, zoomEquivalentViewport: 640 }, null, 2));
ws.close();
assert.equal(failures.length, 0, "Public responsive browser acceptance failed");
