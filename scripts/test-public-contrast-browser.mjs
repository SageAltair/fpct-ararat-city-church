import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3104";
const cdpEndpoint = process.env.FPCT_CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const targetResponse = await fetch(cdpEndpoint + "/json/new?" + baseUrl + "/sw", { method: "PUT" });
assert.ok(targetResponse.ok, "Edge DevTools endpoint unavailable");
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

const routes = ["/sw", "/sw/about", "/sw/ministries", "/sw/church-life", "/sw/resources", "/en", "/en/about", "/en/ministries", "/en/church-life", "/en/resources"];
const samples = [
  [".hero .button-light", "homepage primary CTA", 4.5],
  [".site-header .brand-name small", "header brand sublabel", 4.5],
  [".site-header .brand-name .brand-location", "header location", 4.5],
  [".site-header .language-switch button:not(.active)", "inactive language control", 4.5],
  [".site-header .main-nav > a[aria-current='page']", "active navigation", 4.5],
  [".approach-section .section-kicker", "approach section label", 4.5],
  [".scriptures-section .section-kicker", "scripture section label", 4.5, "#173c30"],
  [".scriptures-section .scriptures-heading h2", "scripture section heading", 3, "#173c30"],
  [".commitment-section .section-kicker", "commitment section label", 4.5],
  [".direction-goal p", "direction card body", 4.5],
  [".resource-card .resource-number", "resource number", 4.5],
  [".resource-card .resource-language", "resource language", 4.5],
  [".public-section .section-kicker", "public section label", 4.5],
];
const expression = '(' + function () {
  function rgb(value) {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const a = m[1].split(",").map(x => Number.parseFloat(x.trim()));
    return [a[0], a[1], a[2], a.length > 3 ? a[3] : 1];
  }
  function background(node) {
    for (let current = node; current && current !== document.documentElement; current = current.parentElement) {
      const parsed = rgb(getComputedStyle(current).backgroundColor);
      if (parsed && parsed[3] > 0.01) {
        if (parsed[3] >= 0.999) return parsed.slice(0, 3);
        const underneath = background(current.parentElement);
        return [0, 1, 2].map(i => parsed[i] * parsed[3] + underneath[i] * (1 - parsed[3]));
      }
    }
    return [255, 255, 255];
  }
  function luminance(channels) {
    const linear = channels.map(v => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }
  function contrast(fg, bg) {
    const a = luminance(fg), b = luminance(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  const checks = [];
  for (const [selector, label, minimum, backgroundOverride] of window.__fpctContrastSamples) {
    const elements = [...document.querySelectorAll(selector)].filter(el => {
      const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    });
    for (const el of elements) {
      const style = getComputedStyle(el);
      const fg = rgb(style.color);
      const bg = backgroundOverride ? backgroundOverride.match(/[a-f\d]{2}/gi).map(v => Number.parseInt(v, 16)) : background(el);
      const size = Number.parseFloat(style.fontSize);
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const threshold = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : minimum;
      checks.push({ label, selector, color: style.color, background: "rgb(" + bg.map(Math.round).join(", ") + ")", ratio: Number(contrast(fg, bg).toFixed(2)), threshold });
    }
  }
  return checks;
}.toString() + ')()';

const failures = [];
let count = 0;
try {
  for (const route of routes) {
    await send("Page.navigate", { url: baseUrl + route });
    await delay(450);
    for (const theme of ["light", "dark"]) {
      await evaluate('localStorage.setItem("fpct-theme","' + theme + '");document.documentElement.dataset.theme="' + theme + '";document.documentElement.style.colorScheme="' + theme + '";window.dispatchEvent(new Event("fpct-theme-change"))');
      await delay(180);
      await evaluate('window.__fpctContrastSamples=' + JSON.stringify(samples));
      const result = await evaluate(expression);
      count += result.length;
      for (const item of result) if (item.ratio < item.threshold) failures.push({ route, theme, ...item });
    }
  }
} finally {
  ws.close();
  await fetch(cdpEndpoint + "/json/close/" + target.id).catch(() => {});
}
console.log("Rendered public contrast checks: " + count + " visible samples across " + routes.length + " routes and both themes.");
if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exitCode = 1;
} else {
  console.log("PASS: all sampled public text/background pairs meet WCAG AA contrast.");
}