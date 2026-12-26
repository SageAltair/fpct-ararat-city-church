import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { config } from "dotenv";

const envPath = path.resolve(".env.local");
config({ path: envPath });
const adminConnectionString = process.env.EMAIL_WEBHOOK_ADMIN_DATABASE_URL;
if (!adminConnectionString) {
  throw new Error("EMAIL_WEBHOOK_ADMIN_DATABASE_URL is required. Use the local PostgreSQL administrator URL; never use the application or migration role.");
}
const adminTarget = new URL(adminConnectionString);
if (!["127.0.0.1", "::1", "localhost"].includes(adminTarget.hostname)
  || adminTarget.pathname !== "/fpct_ararat_city_church_local") {
  throw new Error("Refusing to provision a non-local or unexpected database.");
}
const password = randomBytes(36).toString("base64url");
const client = new Client({ connectionString: adminConnectionString });

async function main() {
  await client.connect();
  try {
    const admin = await client.query(
      "SELECT rolsuper, rolcreaterole FROM pg_roles WHERE rolname=current_user",
    );
    if (!admin.rows[0]?.rolsuper && !admin.rows[0]?.rolcreaterole) {
      throw new Error("The supplied local database role cannot create PostgreSQL roles.");
    }
    const functionExists = await client.query(
      "SELECT to_regprocedure('app.persist_resend_campaign_event(text,text,text,timestamp with time zone,text,text,text,boolean)') IS NOT NULL AS exists",
    );
    if (!functionExists.rows[0].exists) throw new Error("Apply migration 0046 before provisioning the webhook login.");

    const group = await client.query("SELECT rolcanlogin,rolsuper,rolcreaterole,rolbypassrls FROM pg_roles WHERE rolname='fpct_email_webhook'");
    if (!group.rowCount) {
      await client.query("CREATE ROLE fpct_email_webhook NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS");
    } else if (group.rows[0].rolcanlogin || group.rows[0].rolsuper || group.rows[0].rolcreaterole || group.rows[0].rolbypassrls) {
      throw new Error("Existing fpct_email_webhook group has unsafe role attributes; refusing to modify it.");
    }

    const existing = await client.query<{ rolname: string }>(
      "SELECT parent.rolname FROM pg_auth_members membership JOIN pg_roles parent ON parent.oid=membership.roleid JOIN pg_roles member ON member.oid=membership.member WHERE member.rolname='fpct_email_webhook_login'",
    );
    if (existing.rows.some((row) => row.rolname !== "fpct_email_webhook")) {
      throw new Error("Existing webhook login has unexpected role memberships; refusing to modify it.");
    }

    const login = await client.query("SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login'");
    if (!login.rowCount) {
      await client.query("CREATE ROLE fpct_email_webhook_login LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3");
    }
    await client.query("ALTER ROLE fpct_email_webhook_login WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3 PASSWORD '" + password + "'");
    await client.query("GRANT fpct_email_webhook TO fpct_email_webhook_login WITH INHERIT TRUE, SET FALSE");
    await client.query("GRANT USAGE ON SCHEMA app TO fpct_email_webhook");
    await client.query("GRANT EXECUTE ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean) TO fpct_email_webhook");

    const webhookUrl = new URL(adminTarget.toString());
    webhookUrl.username = "fpct_email_webhook_login";
    webhookUrl.password = password;
    webhookUrl.searchParams.delete("sslmode");
    webhookUrl.searchParams.delete("sslrootcert");

    let envText = readFileSync(envPath, "utf8");
    const line = "EMAIL_WEBHOOK_DATABASE_URL=" + webhookUrl.toString();
    if (/^EMAIL_WEBHOOK_DATABASE_URL=.*$/m.test(envText)) {
      envText = envText.replace(/^EMAIL_WEBHOOK_DATABASE_URL=.*$/m, line);
    } else {
      envText = envText.replace(/\s*$/, "") + "\n" + line + "\n";
    }
    writeFileSync(envPath, envText, "utf8");

    const verified = await client.query(
      "SELECT r.rolcanlogin,r.rolsuper,r.rolcreatedb,r.rolcreaterole,r.rolbypassrls,pg_has_role('fpct_email_webhook_login','fpct_email_webhook','USAGE') AS inherits_webhook_group FROM pg_roles r WHERE r.rolname='fpct_email_webhook_login'",
    );
    const role = verified.rows[0];
    if (!role?.rolcanlogin || role.rolsuper || role.rolcreatedb || role.rolcreaterole || role.rolbypassrls || !role.inherits_webhook_group) {
      throw new Error("Provisioned webhook login failed its role-attribute verification.");
    }
    console.log("PASS: local-only webhook login provisioned; secret stored only in ignored .env.local.");
    console.log("PASS: login is non-superuser, cannot create databases/roles, cannot bypass RLS, and inherits only the webhook group.");
    console.log("Restart the local Next.js process to load EMAIL_WEBHOOK_DATABASE_URL.");
  } finally {
    await client.end();
  }
}
main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
