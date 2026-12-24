import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const pinned = String(manifest.packageManager || "").match(/^pnpm@([^+]+)/)?.[1];
assert.ok(pinned, "package.json must pin pnpm with packageManager");

const workflow = fs.readFileSync(path.join(root, ".github/workflows/deploy.yml"), "utf8");
const setup = workflow.match(/- name: Setup pnpm[\s\S]*?version:\s*([^\s]+)/);
assert.ok(setup, "GitHub Pages workflow must declare its pnpm version");
assert.equal(setup[1], pinned, `workflow pnpm ${setup[1]} must match packageManager pnpm ${pinned}`);

console.log(`WORKFLOW_TOOLCHAIN_PASS: GitHub Actions uses pinned pnpm ${pinned}`);
