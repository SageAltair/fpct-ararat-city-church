import assert from "node:assert/strict";
import { securityHeadersForEnvironment } from "../next.config";

const required = new Map([
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ["X-Permitted-Cross-Domain-Policies", "none"],
]);

for (const environment of [undefined, "preview", "development"]) {
  const headers = new Map(securityHeadersForEnvironment(environment).map(({ key, value }) => [key, value]));
  for (const [key, value] of required) assert.equal(headers.get(key), value, `${key} must be present in ${environment ?? "local"}`);
  assert.equal(headers.has("Strict-Transport-Security"), false, `HSTS must not be emitted in ${environment ?? "local"}`);
}

const production = new Map(securityHeadersForEnvironment("production").map(({ key, value }) => [key, value]));
for (const [key, value] of required) assert.equal(production.get(key), value);
assert.equal(production.get("Strict-Transport-Security"), "max-age=31536000");
assert.equal(production.has("Content-Security-Policy"), false, "Do not ship an unreviewed CSP that could break auth, media or external integrations.");

console.log("Security header policy: PASS (baseline headers everywhere, HSTS only on Vercel production, request-scoped CSP handled by preview proxy)");
