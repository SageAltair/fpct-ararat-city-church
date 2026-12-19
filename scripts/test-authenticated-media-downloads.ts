import { config } from "dotenv";
config({ path: ".env.local" });
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { hashPassword } from "better-auth/crypto";

async function main() {
  const { auth, databasePool } = await import("../src/lib/auth/index");
  const userId = randomUUID();
  const email = "fpct-media-download-e2e-" + userId + "@example.invalid";
  const password = randomBytes(32).toString("base64url") + "Aa1!";
  const files = [
    "1e4827f0-225b-40a9-991c-0f94cbe5e858.png",
    "60955b76-42ea-47f1-92f3-7da12d3975e7.png",
  ];
  let userCreated = false;
  try {
    const passwordHash = await hashPassword(password);
    await databasePool.query(
      `INSERT INTO public."user" (id,name,email,"emailVerified","createdAt","updatedAt",role,banned) VALUES ($1,$2,$3,true,NOW(),NOW(),$4,false)`,
      [userId, "Temporary FPCT Media Download E2E", email, "super_admin"],
    );
    userCreated = true;
    await databasePool.query(
      `INSERT INTO public."account" (id,"accountId","providerId","userId",password,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,NOW(),NOW())`,
      [randomUUID(), userId, "credential", userId, passwordHash],
    );
    const signIn = await auth.handler(new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password, rememberMe: false }),
    }));
    const signInBody = await signIn.text();
    assert.equal(signIn.status, 200, "Better Auth sign-in failed: " + signIn.status + " " + signInBody.slice(0, 300));
    const setCookies = signIn.headers.getSetCookie ? signIn.headers.getSetCookie() : [signIn.headers.get("set-cookie") || ""];
    const cookieHeader = setCookies.map((v) => v.split(";")[0]).filter(Boolean).join("; ");
    assert.ok(cookieHeader.length > 0, "Better Auth did not issue a session cookie.");
    console.log("PASS: temporary Better Auth super-admin session created.");
    for (const filename of files) {
      const url = "http://localhost:3000/api/media/files/" + filename;
      const anonymous = await fetch(url);
      assert.equal(anonymous.status, 401, filename + " should reject anonymous access.");
      const response = await fetch(url, { headers: { cookie: cookieHeader } });
      assert.equal(response.status, 200, filename + " authenticated download failed: HTTP " + response.status + " " + (await response.clone().text()).slice(0, 200));
      assert.match(response.headers.get("content-type") || "", /image\/png/i);
      assert.match(response.headers.get("content-disposition") || "", /attachment/i);
      assert.ok((response.headers.get("content-disposition") || "").includes(filename));
      const bytes = new Uint8Array(await response.arrayBuffer());
      assert.ok(bytes.length >= 8, filename + " response was empty or truncated.");
      assert.deepEqual(Array.from(bytes.slice(0, 8)), [137,80,78,71,13,10,26,10], filename + " is not a valid PNG.");
      console.log("PASS: " + filename + " authenticated HTTP 200, private authorization, attachment headers, valid PNG (" + bytes.length + " bytes).");
    }
  } finally {
    if (userCreated) {
      await databasePool.query(`DELETE FROM public."session" WHERE "userId"=$1`, [userId]).catch(() => undefined);
      await databasePool.query(`DELETE FROM public."account" WHERE "userId"=$1`, [userId]).catch(() => undefined);
      await databasePool.query(`DELETE FROM public."user" WHERE id=$1`, [userId]).catch(() => undefined);
      console.log("PASS: temporary E2E account and session cleaned up.");
    }
    await databasePool.end();
  }
}
main().catch((error) => { console.error("FAIL:", error?.message || error); process.exitCode = 1; });