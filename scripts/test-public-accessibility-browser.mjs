import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3104";
const cdpEndpoint = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const targetResponse = await fetch(`${cdpEndpoint}/json/new?${baseUrl}/sw`, { method: "PUT" });
assert.ok(targetResponse.ok, `Chrome DevTools endpoint unavailable at ${cdpEndpoint}`);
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
await send("Page.enable");
await send("Runtime.enable");
await send("Fetch.enable", { patterns: [{ urlPattern: "*://*/api/engagement*", requestStage: "Request" }] });
const paths = ["/sw", "/sw/about", "/sw/ministries", "/sw/church-life", "/sw/resources", "/sw/visit", "/sw/contact", "/en", "/en/about", "/en/ministries", "/en/church-life", "/en/resources", "/en/visit", "/en/contact"];
const results = [];
for (const path of paths) {
  await send("Page.navigate", { url: `${baseUrl}${path}` });
  await delay(700);
  const expectedLanguage = path.startsWith("/en") ? "en" : "sw";
  for (let attempt = 0; attempt < 40; attempt++) {
    const currentLanguage = await evaluate('document.documentElement.lang');
    if (currentLanguage === expectedLanguage) break;
    await delay(250);
  }
  const result = await evaluate(`(()=>{
    const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"};
    const name=e=>(e.getAttribute("aria-label")||e.getAttribute("title")||e.innerText||e.textContent||e.querySelector("img")?.alt||"").trim().replace(/\\s+/g," ");
    const links=[...document.querySelectorAll("a")].filter(visible).filter(e=>!name(e)).map(e=>({href:e.getAttribute("href"),html:e.outerHTML.slice(0,180)}));
    const buttons=[...document.querySelectorAll("button")].filter(visible).filter(e=>!name(e)).map(e=>e.outerHTML.slice(0,180));
    const images=[...document.querySelectorAll("img")].filter(visible).filter(e=>!e.hasAttribute("alt")).map(e=>e.getAttribute("src"));
    const landmarks={banner:document.querySelectorAll("header,[role=banner]").length,navigation:document.querySelectorAll("nav,[role=navigation]").length,main:document.querySelectorAll("main,[role=main]").length,contentinfo:document.querySelectorAll("footer,[role=contentinfo]").length};
    return {path:location.pathname,title:document.title,h1:[...document.querySelectorAll("h1")].filter(visible).length,landmarks,unnamedLinks:links,unnamedButtons:buttons,imagesWithoutAlt:images,documentLanguage:document.documentElement.lang};
  })()`);
  results.push(result);
}
const failures = results.filter(x=>x.h1!==1||x.landmarks.banner<1||x.landmarks.navigation<1||x.landmarks.main<1||x.landmarks.contentinfo<1||x.unnamedLinks.length||x.unnamedButtons.length||x.imagesWithoutAlt.length||x.documentLanguage!==(x.path.startsWith("/en")?"en":"sw"));
console.log(JSON.stringify({pages:results.length,failed:failures.length,results},null,2));
ws.close();
assert.equal(failures.length,0,"Public accessibility DOM baseline failed");


