import assert from "node:assert/strict";
import { resolveCspMode } from "../src/modules/security/csp-rollout";

assert.equal(resolveCspMode({ vercelEnv: "development", configuredMode: "enforce", gitBranch: "staging/task-18-email-campaign-audit" }), "off");
assert.equal(resolveCspMode({ vercelEnv: "production", configuredMode: "enforce", gitBranch: "staging/task-18-email-campaign-audit" }), "off");
assert.equal(resolveCspMode({ vercelEnv: "preview", configuredMode: "enforce", gitBranch: "feature/other" }), "report-only");
assert.equal(resolveCspMode({ vercelEnv: "preview", configuredMode: "report-only", gitBranch: "staging/task-18-email-campaign-audit" }), "report-only");
assert.equal(resolveCspMode({ vercelEnv: "preview", configuredMode: "enforce", gitBranch: "staging/task-18-email-campaign-audit" }), "enforce");

console.log("CSP rollout gate: PASS (enforcement restricted to explicitly enabled staging branch)");
