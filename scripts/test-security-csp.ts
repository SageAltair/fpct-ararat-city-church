import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildContentSecurityPolicy } from "../src/modules/security/content-security-policy";
import { resolveCspMode } from "../src/modules/security/csp-rollout";

const nonce = "YWJjZGVmZ2hpamtsbW5vcA==";
const policy = buildContentSecurityPolicy(nonce);
const directives = new Map(policy.split("; ").map((part) => {
  const [name, ...values] = part.trim().split(/\s+/);
  return [name, values.join(" ")];
}));

assert.equal(directives.get("default-src"), "'self'");
assert.equal(directives.get("script-src"), `'self' 'nonce-${nonce}'`);
assert.equal(directives.get("style-src"), `'self' 'nonce-${nonce}'`);
assert.equal(directives.get("style-src-attr"), "'unsafe-inline'");
assert.equal(directives.get("img-src"), "'self' data: blob:");
assert.equal(directives.get("font-src"), "'self' data:");
assert.equal(directives.get("connect-src"), "'self'");
assert.equal(directives.get("object-src"), "'none'");
assert.equal(directives.get("base-uri"), "'self'");
assert.equal(directives.get("form-action"), "'self'");
assert.equal(directives.get("frame-ancestors"), "'none'");
assert.equal(policy.includes("'unsafe-eval'"), false);
assert.equal(policy.includes("script-src 'unsafe-inline'"), false);
assert.throws(() => buildContentSecurityPolicy("not a nonce"), /valid base64 request nonce/);
assert.throws(() => buildContentSecurityPolicy(""), /valid base64 request nonce/);

assert.equal(resolveCspMode({ vercelEnv: "development", configuredMode: "enforce", gitBranch: "staging/task-18-email-campaign-audit" }), "off");
assert.equal(resolveCspMode({ vercelEnv: "production", configuredMode: "enforce", gitBranch: "staging/task-18-email-campaign-audit" }), "off");
assert.equal(resolveCspMode({ vercelEnv: "preview", configuredMode: "enforce", gitBranch: "feature/other" }), "report-only");
assert.equal(resolveCspMode({ vercelEnv: "preview", configuredMode: "report-only", gitBranch: "staging/task-18-email-campaign-audit" }), "report-only");
assert.equal(resolveCspMode({ vercelEnv: "preview", configuredMode: "enforce", gitBranch: "staging/task-18-email-campaign-audit" }), "enforce");

const proxy = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
assert.match(proxy, /requestHeaders\.set\("Content-Security-Policy", policy\)/);
assert.match(proxy, /response\.headers\.set\("Content-Security-Policy", policy\)/);
assert.match(proxy, /response\.headers\.set\("Content-Security-Policy-Report-Only", policy\)/);
assert.match(proxy, /VERCEL_GIT_COMMIT_REF/);
assert.match(proxy, /FPCT_CSP_MODE/);
assert.match(proxy, /NextResponse\.next\(\{[\s\S]*request:\s*\{\s*headers:\s*requestHeaders/);
assert.ok(proxy.includes('matcher: ["/((?!api/|_next/|.*\\\\..*).*)"]'));
assert.match(layout, /export const dynamic = "force-dynamic"/);

console.log("CSP policy contract: PASS (per-request nonce, staging-branch enforcement gate, report-only fallback, no unsafe-eval or inline scripts)");
