import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const chrome = read("../src/app/components/PublicSiteChrome.tsx");
const home = read("../src/app/PublicPageContent.tsx");
const localized = read("../src/app/[locale]/[[...slug]]/page.tsx");
const visitor = read("../src/app/components/PublicVisitorPage.tsx");
const settingsApi = read("../src/app/api/public/church-settings/route.ts");

assert.match(chrome, /"\/visit","\/contact"/);
assert.match(chrome, /localizedHref\("\/visit"\)/);
assert.match(chrome, /localizedHref\("\/contact"\)/);
assert.match(home, /localizedPath\("\/visit"\)/);
assert.match(home, /localizedPath\("\/contact"\)/);
assert.match(localized, /path === "visit"/);
assert.match(localized, /path === "contact"/);
assert.match(visitor, /service_schedule_sw/);
assert.match(visitor, /service_schedule_en/);
assert.match(visitor, /settings\?\.address_line/);
assert.match(visitor, /Please contact us for the correct time before visiting/);
assert.match(visitor, /Tafadhali wasiliana nasi ili kupata muda sahihi kabla ya kuja/);
assert.match(visitor, /rel="noreferrer"/);
assert.match(visitor, /encodeURIComponent\(settings\.address_line/);
assert.match(visitor, /mailto:/);
assert.match(visitor, /wa\.me/);
assert.doesNotMatch(visitor, /<form\b/);
assert.match(settingsApi, /address_line:settings\.address_line/);
assert.match(settingsApi, /service_schedule_en:settings\.service_schedule_en/);
assert.match(settingsApi, /service_schedule_sw:settings\.service_schedule_sw/);

console.log("Public visitor journey contract: PASS (locale routes, home CTA, contact, verified schedule/address, safe fallback, WhatsApp/email, no unprotected public form)");
