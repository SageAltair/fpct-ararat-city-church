import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.staging.local", override: true });

const baseURL = "http://localhost:3001";
process.env.BETTER_AUTH_URL = baseURL;
process.env.NEXT_DIST_DIR = ".next-staging-auth-qa";

const approved = [
  { email: "mwaigos123@gmail.com", password: process.env.FPCT_ADMIN_1_PASSWORD },
  { email: "altairsage@gmail.com", password: process.env.FPCT_ADMIN_2_PASSWORD },
] as const;

const routes = [
  "/admin",
  "/admin/attendance",
  "/admin/attendance/new",
  "/admin/attendance/reports",
  "/admin/care",
  "/admin/communication",
  "/admin/content",
  "/admin/finance",
  "/admin/members",
  "/admin/members/new",
  "/admin/ministries",
  "/admin/reports",
  "/admin/requests",
  "/admin/settings",
  "/admin/visitors",
  "/admin/visitors/new",
] as const;

let server: ChildProcess | undefined;

function assertStagingEnvironment() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  assert.match(host, /\.pooler\.supabase\.com$/i, "Must connect to Supabase staging pooler");
  assert.ok(process.env.BETTER_AUTH_SECRET, "Staging Better Auth secret is required");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Staging Supabase URL mismatch");
  for (const account of approved) {
    assert.ok(account.password && account.password.length >= 12, "Secure password input missing for " + account.email);
  }
}

async function waitForServer(child: ChildProcess) {
  const deadline = Date.now() + 180_000;
  let lastError = "server not ready";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Staging Next.js server exited early with code " + child.exitCode);
    try {
      const response = await fetch(baseURL + "/login", { signal: AbortSignal.timeout(3000) });
      if (response.status < 500) return;
      lastError = "HTTP " + response.status;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "connection failed";
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  throw new Error("Staging Next.js server did not become ready: " + lastError);
}

async function main() {
  assertStagingEnvironment();

  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", "3001"], {
    cwd: process.cwd(),
    env: { ...process.env, BETTER_AUTH_URL: baseURL, NEXT_DIST_DIR: ".next-staging-auth-qa" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stdout?.on("data", chunk => process.stdout.write("[staging-next] " + chunk.toString()));
  server.stderr?.on("data", chunk => process.stderr.write("[staging-next] " + chunk.toString()));
  await waitForServer(server);
  console.log("PASS isolated Next.js server is serving with staging environment on localhost:3001");

  // Authenticate through the actual Next.js HTTP endpoint. Importing the auth
  // module here would create a second PostgreSQL pool alongside the app server.
  for (const account of approved) {
    const signIn = await fetch(baseURL + "/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: baseURL,
        "user-agent": "FPCT-Staging-Dashboard-QA/1.0",
      },
      body: JSON.stringify({ email: account.email, password: account.password }),
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    assert.equal(signIn.status, 200, account.email + " staging HTTP sign-in");
    const setCookies = typeof signIn.headers.getSetCookie === "function"
      ? signIn.headers.getSetCookie()
      : [signIn.headers.get("set-cookie") ?? ""];
    const cookie = setCookies.flatMap(value => value.split(/,(?=[^;]+=)/))
      .map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
    assert.ok(cookie.includes("better-auth.session_token="), account.email + " session cookie");

    const dashboard = await fetch(baseURL + "/admin", {
      headers: { cookie },
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
    });
    assert.equal(dashboard.status, 200, account.email + " authenticated /admin HTTP status");
    const dashboardHTML = await dashboard.text();
    assert.match(dashboardHTML, /<html/i, account.email + " dashboard HTML rendered");
    assert.doesNotMatch(dashboardHTML, /name="password"|Sign in to your account/i, account.email + " must not receive login page");
    console.log("PASS " + account.email + ": authenticated /admin rendered HTTP 200");

    for (const route of routes.slice(1)) {
      const response = await fetch(baseURL + route, {
        headers: { cookie },
        redirect: "manual",
        signal: AbortSignal.timeout(60_000),
      });
      assert.equal(response.status, 200, account.email + " " + route + " HTTP status");
      const html = await response.text();
      assert.match(html, /<html/i, account.email + " " + route + " HTML rendered");
      console.log("PASS " + account.email + ": " + route);
    }

    const signOut = await fetch(baseURL + "/api/auth/sign-out", {
      method: "POST",
      headers: { cookie, origin: baseURL },
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    assert.equal(signOut.status, 200, account.email + " sign-out");
    console.log("PASS " + account.email + ": logout");
  }
}

main().catch(error => {
  console.error("FAIL staging authenticated dashboard QA:", error instanceof Error ? error.stack ?? error.message : "Unknown error");
  process.exitCode = 1;
}).finally(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise<void>(resolve => {
      if (!server || server.exitCode !== null) return resolve();
      server.once("exit", () => resolve());
      setTimeout(() => resolve(), 5000).unref();
    });
  }
  for (const key of ["FPCT_ADMIN_1_PASSWORD", "FPCT_ADMIN_2_PASSWORD"]) delete process.env[key];
});
