import assert from "node:assert/strict";
import dotenv from "dotenv";

dotenv.config({ path: process.env.FPCT_ENV_FILE ?? ".env.staging.local", override: true });

const approved = [
  { email: "mwaigos123@gmail.com", password: process.env.FPCT_ADMIN_1_PASSWORD },
  { email: "altairsage@gmail.com", password: process.env.FPCT_ADMIN_2_PASSWORD },
] as const;

for (const account of approved) {
  if (!account.password || account.password.length < 12) {
    throw new Error("Missing or invalid secure password input for an approved staging admin.");
  }
}
if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET) {
  throw new Error("Staging authentication environment is incomplete.");
}

let closeDatabasePool: (() => Promise<void>) | undefined;

const permissions = [
  ["dashboard", ["read"], true],
  ["members", ["read"], true],
  ["members", ["create"], true],
  ["members", ["update"], true],
  ["members", ["delete"], true],
  ["user", ["list"], true],
  ["session", ["revoke"], true],
] as const;

async function main() {
  const { auth, databasePool } = await import("../src/lib/auth/index");
  closeDatabasePool = () => databasePool.end();

  for (const account of approved) {
    const response = await auth.handler(new Request(
      new URL("/api/auth/sign-in/email", process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
      {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000", "user-agent": "FPCT-Staging-Auth-QA/1.0" },
        body: JSON.stringify({ email: account.email, password: account.password }),
      },
    ));
    assert.equal(response.status, 200, account.email + " sign-in HTTP status");
    const setCookies = typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie") ?? ""];
    const cookie = setCookies.flatMap(value => value.split(/,(?=[^;]+=)/))
      .map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
    assert.ok(cookie.includes("better-auth.session_token="), account.email + " session cookie issued");

    const sessionResponse = await auth.handler(new Request(
      new URL("/api/auth/get-session", process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
      { headers: { cookie, origin: "http://localhost:3000" } },
    ));
    assert.equal(sessionResponse.status, 200, account.email + " session HTTP status");
    const session = await sessionResponse.json() as { user?: { id?: string; email?: string; role?: string; emailVerified?: boolean } } | null;
    assert.ok(session?.user?.id, account.email + " authenticated session exists");
    assert.equal(session.user.email?.toLowerCase(), account.email, account.email + " session identity");
    assert.equal(session.user.role, "super_admin", account.email + " session role");
    assert.equal(session.user.emailVerified, true, account.email + " verified session");

    for (const [resource, actions, expected] of permissions) {
      const result = await auth.api.userHasPermission({
        body: { userId: session.user.id, permissions: { [resource]: [...actions] } },
      }) as { success: boolean };
      assert.equal(result.success, expected, account.email + " permission " + resource + "." + actions.join(","));
    }

    const signOutResponse = await auth.handler(new Request(
      new URL("/api/auth/sign-out", process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
      { method: "POST", headers: { cookie, origin: "http://localhost:3000" } },
    ));
    assert.equal(signOutResponse.status, 200, account.email + " sign-out status");
    const revokedResponse = await auth.handler(new Request(
      new URL("/api/auth/get-session", process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
      { headers: { cookie, origin: "http://localhost:3000" } },
    ));
    assert.ok(!(await revokedResponse.json()), account.email + " session revoked after sign-out");
    console.log("PASS " + account.email + ": password sign-in, session identity, verified super_admin role, dashboard permission, member read/create/update/delete, user list, session revoke, logout.");
  }
}

main().catch(error => {
  console.error("FAIL staging super-admin authentication QA:", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
}).finally(async () => {
  if (closeDatabasePool) await closeDatabasePool();
  for (const key of ["FPCT_ADMIN_1_PASSWORD", "FPCT_ADMIN_2_PASSWORD"]) delete process.env[key];
});
