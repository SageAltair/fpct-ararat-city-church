import { config } from "dotenv";
import { spawnSync } from "node:child_process";

config({ path: ".env.local" });

if (!process.env.DATABASE_MIGRATION_URL) {
  throw new Error("DATABASE_MIGRATION_URL is required to run authentication migrations.");
}

// Keep the CLI pinned to the Better Auth version in pnpm-lock.yaml (1.7.30).
// The Better Auth CLI reads DATABASE_URL. Point it at the DDL-capable account
// only for this child process; the application keeps using DATABASE_URL.
const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_MIGRATION_URL,
};

const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const result = spawnSync(
  command,
  ["dlx", "auth@1.7.30", "migrate", "--config", "src/lib/auth/index.ts", "--yes"],
  { stdio: "inherit", env, shell: process.platform === "win32" },
);

if (result.error) throw result.error;
process.exit(result.status ?? 1);
