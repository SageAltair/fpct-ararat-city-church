import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const pinned = String(manifest.packageManager || "").match(/^pnpm@([^+]+)/)?.[1];
assert.ok(pinned, "package.json must pin pnpm with packageManager");

const deployWorkflow = fs.readFileSync(path.join(root, ".github/workflows/deploy.yml"), "utf8");
const deploySetup = deployWorkflow.match(/version:\s*([^\s]+)/);
assert.ok(deploySetup, "GitHub Pages workflow must declare its pnpm version");
assert.equal(deploySetup[1], pinned, "deploy workflow pnpm version must match packageManager");
const deployGateIndex = deployWorkflow.indexOf("run: pnpm quality:ci");
const deployBuildIndex = deployWorkflow.indexOf("name: Build static website");
assert.ok(deployGateIndex >= 0 && deployGateIndex < deployBuildIndex, "existing deployment must run the quality gate before building or publishing");

const qualityWorkflow = fs.readFileSync(path.join(root, ".github/workflows/quality.yml"), "utf8");
const qualitySetup = qualityWorkflow.match(/version:\s*([^\s]+)/);
assert.ok(qualityWorkflow.includes("  pull_request:"), "quality workflow must run on pull requests");
assert.ok(qualityWorkflow.includes("branches: [main]"), "quality workflow must run on main pushes");
assert.ok(qualityWorkflow.includes("  contents: read"), "quality workflow must use read-only repository permissions");
assert.ok(qualitySetup, "quality workflow must declare its pnpm version");
assert.equal(qualitySetup[1], pinned, "quality workflow pnpm version must match packageManager");
assert.ok(qualityWorkflow.includes("run: pnpm quality:ci"), "quality workflow must invoke the maintained release gate");
assert.equal(manifest.scripts?.["quality:ci"], "node scripts/run-quality-gate.mjs", "package.json must expose the maintained quality command");

const gate = fs.readFileSync(path.join(root, "scripts/run-quality-gate.mjs"), "utf8");
for (const required of ["lint:source", "typecheck", "test:authorization", "test:public-visitor", "test:resend-webhook", "build"]) {
  assert.ok(gate.includes('"' + required + '"'), "quality gate must include " + required);
}
for (const unsafe of ["test:staging:", "test:imports:e2e", "test:finance:imports:e2e", "email:test"]) {
  assert.ok(!gate.includes('"' + unsafe), "quality gate must not invoke environment-dependent task " + unsafe);
}

console.log("WORKFLOW_TOOLCHAIN_PASS: deployment and PR quality workflows use pinned pnpm " + pinned + "; deploy is gated and staging/live-email tasks are excluded");
