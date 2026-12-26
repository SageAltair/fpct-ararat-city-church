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

const routes = ["/sw", "/en"];
const viewports = [{ width: 1365, height: 900 }, { width: 390, height: 844 }];
const failures = [];
let samples = 0;
try {
  await send("Page.enable");
  await send("Runtime.enable");
  for (const viewport of viewports) {
    await send("Emulation.setDeviceMetricsOverride", { ...viewport, deviceScaleFactor: 1, mobile: viewport.width < 600 });
    for (const route of routes) {
      await send("Page.navigate", { url: baseUrl + route });
      await delay(700);
      for (const theme of ["light", "dark"]) {
        await evaluate('localStorage.setItem("fpct-theme","' + theme + '");document.documentElement.dataset.theme="' + theme + '";document.documentElement.style.colorScheme="' + theme + '"');
        await delay(120);
        const result = await evaluate(`(async () => {
          const hero = document.querySelector(".hero");
          const img = document.querySelector(".hero-photo");
          const shade = document.querySelector(".hero-photo-shade");
          if (!hero || !img || !shade || !img.complete || !img.naturalWidth) throw new Error("Homepage hero photo is unavailable");
          const heroRect = hero.getBoundingClientRect();
          const width = Math.max(1, Math.round(heroRect.width));
          const height = Math.max(1, Math.round(heroRect.height));
          const style = getComputedStyle(img);
          const shadeStyle = getComputedStyle(shade).backgroundImage;
          const firstGradient = shadeStyle.match(/rgba\\(9,\\s*29,\\s*22,\\s*([\\d.]+)\\)\\s*0%[^,]*,\\s*rgba\\(9,\\s*29,\\s*22,\\s*([\\d.]+)\\)\\s*100%/);
          if (!firstGradient) throw new Error("Hero image scrim no longer has the tested dark-green 0%-100% stops: " + shadeStyle);
          const alphaLeft = Number(firstGradient[1]);
          const alphaRight = Number(firstGradient[2]);
          if (alphaLeft < 0.92 || alphaRight < 0.82) throw new Error("Hero photo scrim is too transparent at an edge: " + alphaLeft + " / " + alphaRight);
          const canvas = document.createElement("canvas");
          canvas.width = width; canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
          const drawWidth = img.naturalWidth * scale, drawHeight = img.naturalHeight * scale;
          const positions = style.objectPosition.match(/[\\d.]+%/g) || ["50%", "38%"];
          const offsetX = (width - drawWidth) * Number.parseFloat(positions[0]) / 100;
          const offsetY = (height - drawHeight) * Number.parseFloat(positions[1] ?? "38%") / 100;
          ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
          const pixels = ctx.getImageData(0, 0, width, height).data;
          const heroBefore = getComputedStyle(hero, "::before").backgroundImage;
          if (!shadeStyle.includes("rgba(7, 22, 17, 0.3)") || !shadeStyle.includes("45%")) throw new Error("Hero vertical scrim stops changed and need test recalibration: " + shadeStyle);
          if (!heroBefore.includes("rgba(10, 34, 27, 0.15)") || !heroBefore.includes("68%")) throw new Error("Hero pseudo-element overlay changed and needs test recalibration: " + heroBefore);
          const beforeAlpha = Number(heroBefore.match(/rgba\\(10,\\s*34,\\s*27,\\s*([\\d.]+)\\)/)?.[1] ?? 0);
          const beforeStop = Number(heroBefore.match(/transparent\\s*([\\d.]+)%/)?.[1] ?? 68) / 100;
          function composite(base, over, alpha) { return base.map((value, index) => value * (1 - alpha) + over[index] * alpha); }
          function parseColor(value) {
            const match = value.match(/rgba?\\(([^)]+)\\)/);
            if (!match) throw new Error("Cannot parse computed text color: " + value);
            const parts = match[1].split(",").map(part => Number.parseFloat(part.trim()));
            return { rgb: parts.slice(0, 3), alpha: parts[3] ?? 1 };
          }
          function luminance(rgb) {
            const linear = rgb.map(value => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
            return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
          }
          function contrast(foreground, background) {
            const a = luminance(foreground), b = luminance(background);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          }
          function backgroundAt(x, y) {
            const index = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4;
            let background = [pixels[index], pixels[index + 1], pixels[index + 2]];
            const horizontal = x / width;
            const alpha = alphaLeft + (alphaRight - alphaLeft) * horizontal;
            background = composite(background, [9, 29, 22], alpha);
            const vertical = y / height;
            const verticalAlpha = vertical >= 0.45 ? 0.30 * (1 - (1 - vertical) / 0.55) : 0;
            background = composite(background, [7, 22, 17], Math.max(0, verticalAlpha));
            return background;
          }
          const checks = [];
          const selectors = [
            [".hero .overline", "hero eyebrow", 4.5, false],
            [".hero h1 span:not(.accent-line)", "hero heading", 3, false],
            [".hero h1 .accent-line", "hero accent heading", 3, false],
            [".hero-description", "hero description", 4.5, false],
            [".hero-foot", "hero footer metadata", 4.5, false],
            [".hero-photo-caption span", "photo caption", 4.5, true]
          ];
          for (const [selector, label, threshold, underPseudo] of selectors) {
            for (const element of document.querySelectorAll(selector)) {
              const rect = element.getBoundingClientRect();
              if (!rect.width || !rect.height) continue;
              const foreground = parseColor(getComputedStyle(element).color);
              let minimum = Infinity, worst = null;
              for (let y = Math.max(0, Math.floor(rect.top - heroRect.top)); y < Math.min(height, Math.ceil(rect.bottom - heroRect.top)); y += 2) {
                for (let x = Math.max(0, Math.floor(rect.left - heroRect.left)); x < Math.min(width, Math.ceil(rect.right - heroRect.left)); x += 2) {
                  let background = backgroundAt(x, y);
                  let text = composite(background, foreground.rgb, foreground.alpha);
                  if (underPseudo) {
                    const overlayAlpha = x / width <= beforeStop ? beforeAlpha * (1 - x / width / beforeStop) : 0;
                    background = composite(background, [10, 34, 27], overlayAlpha);
                    text = composite(text, [10, 34, 27], overlayAlpha);
                  }
                  const value = contrast(text, background);
                  if (value < minimum) { minimum = value; worst = { x, y, background: background.map(Math.round) }; }
                }
              }
              checks.push({ label, selector, foreground: getComputedStyle(element).color, minimum: Number(minimum.toFixed(2)), threshold, pass: minimum >= threshold, worst });
            }
          }
          return { scrim: { alphaLeft, alphaRight }, image: [img.naturalWidth, img.naturalHeight], checks };
        })()`);
        for (const check of result.checks) {
          samples++;
          if (!check.pass) failures.push({ viewport, route, theme, ...check });
        }
      }
    }
  }
} finally {
  ws.close();
  await fetch(cdpEndpoint + "/json/close/" + target.id).catch(() => {});
}
console.log("Hero photo contrast: " + samples + " rendered text/background checks across 2 locales, 2 themes and desktop/mobile viewports.");
if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exitCode = 1;
} else {
  console.log("PASS: every sampled hero text/photo pair meets its WCAG AA contrast threshold.");
}
