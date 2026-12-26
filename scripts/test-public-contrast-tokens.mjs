import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/fpct-design-overrides.css", import.meta.url), "utf8");
function luminance(hex) {
  const channels = hex.match(/[a-f\d]{2}/gi).map(v => parseInt(v, 16) / 255);
  const linear = channels.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function ratio(foreground, background) {
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const checks = [
  ["inactive language/header metadata", "#59665e", "#f7f7f3", 4.5],
  ["active navigation", "#705421", "#fbfaf6", 4.5],
  ["forest-section kicker", "#e0c78f", "#173d30", 4.5],
  ["scripture section kicker on forest gradient", "#e0c78f", "#173c30", 4.5],
  ["scripture section heading on forest gradient", "#ffffff", "#173c30", 3],
  ["direction-card body", "#59665e", "#edf0e9", 4.5],
  ["dark header metadata", "#b7c3b9", "#111b17", 4.5],
  ["dark forest-section kicker", "#d2b77f", "#173d30", 4.5],
  ["light hero primary CTA", "#193d30", "#f3f0e7", 4.5],
  ["dark hero primary CTA", "#193d30", "#f3f0e7", 4.5],
];
for (const [name, foreground, background, minimum] of checks) {
  const actual = ratio(foreground, background);
  assert.ok(actual >= minimum, name + ": " + actual.toFixed(2) + ":1 is below " + minimum + ":1");
}
for (const selector of [
  '.site-header .brand-name small',
  '.site-header .language-switch button',
  '.site-header .main-nav > a[aria-current="page"]',
  '.approach-section .section-kicker',
  '.scriptures-section .section-kicker',
  '.commitment-section .section-kicker',
  'html[data-theme="dark"] .site-header .main-nav > a[aria-current="page"]',
  'html[data-theme="dark"] .approach-section .section-kicker',
  '.scriptures-section .scriptures-heading h2',
]) assert.ok(css.includes(selector), "Missing contrast selector: " + selector);
assert.ok(css.includes("--fpct-home-button-light-bg:var(--cream)"), "Hero CTA must use the accessible light surface in both themes");
console.log("PASS: " + checks.length + " public foreground/background pairs meet the applicable WCAG AA contrast thresholds; light/dark selectors are present.");
