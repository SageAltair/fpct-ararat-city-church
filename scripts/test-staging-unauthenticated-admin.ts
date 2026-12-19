import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.staging.local", override: true });
const baseURL = "http://localhost:3001";
process.env.BETTER_AUTH_URL = baseURL;
process.env.NEXT_DIST_DIR = ".next-staging-auth-qa";
const routes = [
  "/admin", "/admin/attendance", "/admin/attendance/new", "/admin/attendance/reports",
  "/admin/care", "/admin/communication", "/admin/content", "/admin/finance",
  "/admin/members", "/admin/members/new", "/admin/ministries", "/admin/reports",
  "/admin/requests", "/admin/settings", "/admin/visitors", "/admin/visitors/new",
] as const;
let server: ChildProcess | undefined;
async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  assert.match(host, /\.pooler\.supabase\.com$/i, "Must use staging Supabase pooler");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Staging Supabase URL mismatch");
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", "3001"], {
    cwd: process.cwd(), env: { ...process.env, BETTER_AUTH_URL: baseURL, NEXT_DIST_DIR: ".next-staging-auth-qa" },
    stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
  });
  server.stdout?.on("data", chunk => process.stdout.write("[staging-next] " + chunk.toString()));
  server.stderr?.on("data", chunk => process.stderr.write("[staging-next] " + chunk.toString()));
  const deadline = Date.now() + 180_000;
  let ready = false;
  while (Date.now() < deadline && server.exitCode === null) {
    try { const res = await fetch(baseURL + "/login", { signal: AbortSignal.timeout(3000) }); if (res.status < 500) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(ready, "Staging QA server did not become ready");
  console.log("PASS isolated staging server ready");
  for (const route of routes) {
    const response = await fetch(baseURL + route, { redirect: "manual", signal: AbortSignal.timeout(60_000) });
    assert.ok([302, 303, 307, 308].includes(response.status), route + " must redirect unauthenticated visitor, got " + response.status);
    const location = response.headers.get("location") ?? "";
    assert.ok(location.includes("/login"), route + " must redirect to /login, got " + location);
    console.log("PASS unauthenticated " + route + " -> " + response.status + " " + location);
  }
  console.log("PASS: " + routes.length + " protected admin routes deny unauthenticated access.");
}
main().catch(error => { console.error("FAIL unauthenticated admin QA:", error instanceof Error ? error.stack ?? error.message : "Unknown error"); process.exitCode = 1; })
.finally(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise<void>(resolve => {
      if (!server || server.exitCode !== null) return resolve();
      server.once("exit", () => resolve());
      setTimeout(resolve, 5000).unref();
    });
  }
});
