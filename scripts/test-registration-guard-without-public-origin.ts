import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { resolvePublicAppUrl } from "../src/lib/public-app-url";

dotenv.config({ path: ".env.local", quiet: true });

async function main() {
  const raw = process.env.DATABASE_URL;
  assert.ok(raw, "DATABASE_URL is required");
  const parsed = new URL(raw);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "Refusing non-local database");
  assert.match(parsed.pathname, /local/i, "Database name must be explicitly local");
  assert.throws(() => resolvePublicAppUrl(), /FPCT_PUBLIC_APP_URL/, "This test requires a local environment without a public email-link origin");

  const { auth, databasePool } = await import("../src/lib/auth/index");
  const tag = randomUUID().replace(/-/g, "").slice(0, 16);
  const adminEmail = `qa-signup-guard-admin-${tag}@example.invalid`;
  const memberEmail = `qa-signup-guard-member-${tag}@example.invalid`;
  const password = "LocalQA!" + randomUUID() + "Aa9";
  let adminId = "";
  let memberId = "";
  let possibleMemberUserId = "";

  try {
    const admin = await auth.api.createUser({
      body: { name: "Local Signup Guard QA", email: adminEmail, password, role: "super_admin" },
    });
    adminId = admin.user.id;

    const inserted = await databasePool.query<{ id: string }>(
      "INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,'Signup Guard','QA',$2,'Singida','sw','active','unknown',$3,$3) RETURNING id",
      [`ACC-QA-SIGNUP-GUARD-${tag}`, memberEmail, adminId],
    );
    memberId = inserted.rows[0].id;

    const eligibility = await fetch("http://localhost:3000/api/registration/eligibility", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: memberEmail }),
    });
    const eligibilityBody = await eligibility.json() as { eligible?: boolean; error?: string };
    assert.equal(eligibility.status, 503, JSON.stringify(eligibilityBody));
    assert.equal(eligibilityBody.eligible, false);

    // Bypass the UI preflight and call Better Auth directly. Its server-side
    // user-create hook must independently refuse an account with no safe link.
    const signUp = await fetch("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ name: "Signup Guard QA", email: memberEmail, password, callbackURL: "/member" }),
    });
    const signUpText = await signUp.text();
    const lookup = await databasePool.query<{ id: string }>(
      'SELECT id FROM public."user" WHERE lower(trim(email))=$1',
      [memberEmail],
    );
    if (lookup.rowCount) possibleMemberUserId = lookup.rows[0].id;
    assert.equal(lookup.rowCount, 0, "Direct sign-up API must not create an account without a safe verification URL. Response: " + signUpText.slice(0, 800));

    const memberState = await databasePool.query<{ auth_user_id: string | null }>(
      "SELECT auth_user_id FROM app.members WHERE id=$1",
      [memberId],
    );
    assert.equal(memberState.rows[0]?.auth_user_id, null, "Member record must remain unlinked");

    console.log("PASS registration fails closed without a public HTTPS origin: eligibility returns 503; direct Better Auth sign-up cannot bypass the server hook; no portal user or member link is created.");
  } finally {
    if (memberId) await databasePool.query("DELETE FROM app.members WHERE id=$1", [memberId]);
    if (possibleMemberUserId) {
      await databasePool.query('DELETE FROM public."session" WHERE "userId"=$1', [possibleMemberUserId]);
      await databasePool.query('DELETE FROM public."account" WHERE "userId"=$1', [possibleMemberUserId]);
      await databasePool.query('DELETE FROM public."user" WHERE id=$1', [possibleMemberUserId]);
    }
    if (adminId) {
      await databasePool.query('DELETE FROM public."session" WHERE "userId"=$1', [adminId]);
      await databasePool.query('DELETE FROM public."account" WHERE "userId"=$1', [adminId]);
      await databasePool.query('DELETE FROM public."user" WHERE id=$1', [adminId]);
    }
    const leftovers = await databasePool.query<{ members: number; users: number }>(
      'SELECT (SELECT count(*)::int FROM app.members WHERE email=$1)::int AS members, (SELECT count(*)::int FROM public."user" WHERE lower(trim(email))=ANY($2::text[]))::int AS users',
      [memberEmail, [adminEmail, memberEmail]],
    );
    assert.deepEqual(leftovers.rows[0], { members: 0, users: 0 }, "Temporary registration-guard fixtures must be fully removed");
    console.log("CLEANUP_PASS", JSON.stringify(leftovers.rows[0]));
    await databasePool.end();
  }
}

main().catch(error => { console.error("REGISTRATION_GUARD_TEST_FAILED", error); process.exitCode = 1; });
