import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Pool } from "pg";
import dotenv from "dotenv";
import { resolvePublicAppUrl } from "../src/lib/public-app-url";

dotenv.config({ path: ".env.staging.local", override: true });
const baseURL = "http://localhost:3001";
const publicURL = process.env.FPCT_PUBLIC_APP_URL ?? "";
assert.ok(publicURL, "FPCT_PUBLIC_APP_URL must be configured to a public staging custom domain before invitation QA.");
const publicHost = new URL(publicURL).hostname;
assert.equal(resolvePublicAppUrl(process.env), new URL(publicURL).origin, "Outbound links must use the configured public custom domain.");
assert.ok(publicHost !== "vercel.app" && !publicHost.endsWith(".vercel.app"), "Vercel preview domains are SSO-protected and cannot be used for recipient links.");
const adminEmail = process.env.FPCT_STAGING_ADMIN_EMAIL ?? "";
const memberEmail = process.env.FPCT_STAGING_INVITATION_RECIPIENT ?? "";
const previousRecipient = process.env.FPCT_STAGING_PREVIOUS_FIXTURE_EMAIL ?? "";
const previousFixtureMemberId = process.env.FPCT_STAGING_PREVIOUS_FIXTURE_MEMBER_ID ?? "";
assert.ok(adminEmail.includes("@"), "FPCT_STAGING_ADMIN_EMAIL is required.");
assert.ok(memberEmail.includes("@"), "FPCT_STAGING_INVITATION_RECIPIENT is required.");
const password = process.env.FPCT_STAGING_ADMIN_PASSWORD ?? "";
let server: ChildProcess | undefined;
let db: Pool | undefined;
let memberId = "";
let recipientCorrected = false;
let adminCookie = "";

function cookies(response: Response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
  return values.flatMap(value => value.split(/,(?=[^;]+=)/))
    .map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
}
async function request(method: string, route: string, cookie = "", body?: unknown) {
  return fetch(baseURL + route, {
    method,
    headers: { origin: baseURL, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
}
async function waitForServer(child: ChildProcess) {
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error("Staging Next server exited: " + child.exitCode);
    try { if ((await fetch(baseURL + "/login", { signal: AbortSignal.timeout(2500) })).status < 500) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Staging Next server did not become ready.");
}
async function main() {
  assert.ok(password.length >= 12, "Secure administrator password was not supplied.");
  const publicProbe = await fetch(new URL("/login", publicURL), { redirect: "manual", signal: AbortSignal.timeout(10_000) });
  const publicRedirect = publicProbe.headers.get("location") ?? "";
  assert.ok(publicProbe.status >= 200 && publicProbe.status < 400 && !/vercel\.com\/login|sso-api/i.test(publicRedirect), "The configured public domain must be reachable without Vercel SSO protection.");
  const dbUrl = new URL(process.env.DATABASE_URL ?? "");
  assert.match(dbUrl.hostname, /\.pooler\.supabase\.com$/i, "Staging pooler required.");
  assert.ok(process.env.SUPABASE_URL?.includes("hbwisnsgduwnphqrmcjp"), "Approved staging Supabase project required.");
  assert.ok(process.env.DATABASE_SSL_CA, "Staging CA certificate required.");
  dbUrl.searchParams.delete("sslmode"); dbUrl.searchParams.delete("sslrootcert");
  db = new Pool({ connectionString: dbUrl.toString(), max: 1, connectionTimeoutMillis: 10_000,
    ssl: { ca: readFileSync(process.env.DATABASE_SSL_CA, "utf8"), rejectUnauthorized: true } });

  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", "3001"], {
    cwd: process.cwd(), env: { ...process.env, BETTER_AUTH_URL: baseURL, NEXT_PUBLIC_APP_URL: publicURL, FPCT_PUBLIC_APP_URL: publicURL, NEXT_DIST_DIR: ".next-staging-invitation-qa" },
    stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
  });
  server.stdout?.on("data", chunk => process.stdout.write("[staging-next] " + chunk.toString()));
  server.stderr?.on("data", chunk => process.stderr.write("[staging-next] " + chunk.toString()));
  await waitForServer(server);
  console.log("PASS isolated staging server ready.");

  const signIn = await request("POST", "/api/auth/sign-in/email", "", { email: adminEmail, password });
  assert.equal(signIn.status, 200, "Staging super-admin sign-in");
  adminCookie = cookies(signIn);
  assert.ok(adminCookie.includes("better-auth.session_token="), "Super-admin session cookie");
  const session = await (await request("GET", "/api/auth/get-session", adminCookie)).json() as { user?: { id?: string; role?: string } };
  const adminId = session.user?.id ?? "";
  assert.ok(adminId && session.user?.role === "super_admin", "Verified staging super-admin session");
  console.log("PASS authenticated staging super-admin session.");

  if (previousRecipient && previousFixtureMemberId) {
    const oldFixture = await db.query<{id:string;member_number:string;auth_user_id:string|null}>("SELECT id,member_number,auth_user_id FROM app.members WHERE id=$1 AND lower(trim(email))=$2 AND deleted_at IS NULL FOR UPDATE", [previousFixtureMemberId, previousRecipient]);
    if (oldFixture.rowCount === 1) {
    const targetUsers = await db.query("SELECT id FROM public.\"user\" WHERE lower(trim(email))=$1", [memberEmail]);
    const targetMembers = await db.query("SELECT id FROM app.members WHERE lower(trim(email))=$1 AND deleted_at IS NULL", [memberEmail]);
    assert.equal(targetUsers.rowCount, 0, "Target email must not already have a portal account.");
    assert.equal(targetMembers.rowCount, 0, "Target email must not already belong to another member.");
    const linkedUserId = oldFixture.rows[0].auth_user_id; assert.ok(linkedUserId, "Synthetic fixture must have a linked portal account.");
    await db.query("BEGIN");
    try {
      await db.query("UPDATE public.\"user\" SET email=$1, \"updatedAt\"=now() WHERE id=$2 AND email=$3", [memberEmail, linkedUserId, previousRecipient]);
      await db.query("UPDATE app.members SET email=$1, updated_by=$2, updated_at=now() WHERE id=$3 AND auth_user_id=$4 AND email=$5", [memberEmail, adminId, oldFixture.rows[0].id, linkedUserId, previousRecipient]);
      await db.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.portal_invitation_recipient_corrected','member',$2,$3::jsonb)", [adminId, oldFixture.rows[0].id, JSON.stringify({ previous_email: previousRecipient, corrected_email: memberEmail, reason: "user_supplied_real_test_address" })]);
      await db.query("COMMIT"); recipientCorrected = true;
      console.log("PASS synthetic QA account email corrected; account identity and role preserved.");
    } catch (error) { await db.query("ROLLBACK"); throw error; }
    }
  }

  const existing = await db.query<{id:string;member_number:string;auth_user_id:string|null}>(
    "SELECT id,member_number,auth_user_id FROM app.members WHERE lower(trim(email))=$1 AND deleted_at IS NULL",
    [memberEmail],
  );
  if (existing.rowCount) {
    assert.equal(existing.rowCount, 1, "Only one synthetic QA member may use the invitation address.");
    assert.match(existing.rows[0].member_number, /^ACC-QA-INVITE-/, "Existing recipient must be the synthetic invitation QA record.");
    assert.ok(existing.rows[0].auth_user_id, "Existing QA recipient must already have its linked portal account.");
    memberId = existing.rows[0].id;
    console.log("PASS safely reusing the existing synthetic QA member; no member record overwritten.");
  } else {
    const inserted = await db.query<{id:string}>(
      "INSERT INTO app.members (member_number,first_name,last_name,email,region,preferred_locale,membership_status,baptism_status,created_by,updated_by) VALUES ($1,'QA Invitation','Recipient',$2,'Singida','sw','active','unknown',$3,$3) RETURNING id",
      ["ACC-QA-INVITE-" + Date.now(), memberEmail, adminId],
    );
    memberId = inserted.rows[0].id;
    console.log("PASS synthetic active staging member created.");
  }

  const before = await db.query<{auth_user_id:string;email_verified:boolean;role:string;member_number:string}>(
    "SELECT m.auth_user_id,u.\"emailVerified\" AS email_verified,u.role,m.member_number FROM app.members m JOIN public.\"user\" u ON u.id=m.auth_user_id WHERE m.id=$1",
    [memberId],
  );
  if (before.rowCount === 0) {
    const invited = await request("POST", "/api/members/" + memberId + "/invite", adminCookie, {});
    const inviteBody = await invited.json() as { success?: boolean; error?: string; message?: string };
    assert.equal(invited.status, 200, "Invitation endpoint: " + JSON.stringify(inviteBody));
    assert.equal(inviteBody.success, true, "Invitation send confirmation");
    console.log("PASS invitation endpoint accepted and completed email-send callback.");
  } else {
    assert.equal(before.rowCount, 1);
    assert.equal(before.rows[0].email_verified, false, "Invitation must not pre-verify email");
    assert.equal(before.rows[0].role, "member", "Invitation account has member role");
    const priorAudit = await db.query<{action:string}>(
      "SELECT action FROM app.audit_log WHERE resource='member' AND resource_id=$1 AND action IN ('member.portal_invitation_prepared','member.portal_invitation_sent') ORDER BY created_at",
      [memberId],
    );
    const actions = priorAudit.rows.map(row => row.action);
    if (recipientCorrected || !actions.includes("member.portal_invitation_sent")) {
      const invited = await request("POST", "/api/members/" + memberId + "/invite", adminCookie, {});
      const inviteBody = await invited.json() as { success?: boolean; error?: string; message?: string };
      assert.equal(invited.status, 200, "Invitation endpoint: " + JSON.stringify(inviteBody));
      assert.equal(inviteBody.success, true, "Invitation send confirmation");
      console.log("PASS invitation endpoint accepted and completed email-send callback.");
    } else {
      console.log("PASS existing invitation-send audit event found; did not send a duplicate invitation.");
    }
  }

  const state = await db.query<{auth_user_id:string;email_verified:boolean;role:string;member_number:string}>(
    "SELECT m.auth_user_id,u.\"emailVerified\" AS email_verified,u.role,m.member_number FROM app.members m JOIN public.\"user\" u ON u.id=m.auth_user_id WHERE m.id=$1",
    [memberId],
  );
  assert.equal(state.rowCount, 1, "Member account link persisted");
  assert.equal(state.rows[0].email_verified, false, "Invitation must not pre-verify email");
  assert.equal(state.rows[0].role, "member", "Invitation account has member role");
  const audit = await db.query<{action:string}>(
    "SELECT action FROM app.audit_log WHERE resource='member' AND resource_id=$1 AND action IN ('member.portal_invitation_prepared','member.portal_invitation_sent') ORDER BY created_at",
    [memberId],
  );
  assert.ok(audit.rows.some(row => row.action === "member.portal_invitation_prepared"), "Invitation preparation audit event");
  assert.ok(audit.rows.some(row => row.action === "member.portal_invitation_sent"), "Invitation sent audit event");
  writeFileSync(".tmp-staging-invitation-qa.json", JSON.stringify({ memberId, email: memberEmail, userId: state.rows[0].auth_user_id, memberNumber: state.rows[0].member_number }, null, 2));
  console.log("PASS member-account link persisted; role=member; emailVerified=false; both audit events persisted.");
  console.log("INVITATION_RECIPIENT=" + memberEmail);
  console.log("INVITATION_MEMBER_ID=" + memberId);
  console.log("ACTION_REQUIRED: check the invitation email in the recipient mailbox and use its password-setup link. QA record is intentionally retained until verification is tested.");
}
main().catch(error => {
  console.error("FAIL invitation workflow:", error instanceof Error ? error.stack ?? error.message : "Unknown error");
  process.exitCode = 1;
}).finally(async () => {
  if (adminCookie) await request("POST", "/api/auth/sign-out", adminCookie, {}).catch(() => undefined);
  if (db) await db.end().catch(() => undefined);
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise<void>(resolve => {
      if (!server || server.exitCode !== null) return resolve();
      server.once("exit", () => resolve());
      setTimeout(resolve, 5000).unref();
    });
  }
  delete process.env.FPCT_STAGING_ADMIN_PASSWORD;
});
