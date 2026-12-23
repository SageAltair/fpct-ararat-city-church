import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
import { Pool } from "pg";
import { parseCsv } from "../src/lib/csv-parser";

dotenv.config({ path: ".env.local", quiet: true });
const baseUrl = "http://localhost:3000";
const emailFor = (kind: string, tag: string, index: number) => `qa-${kind}-${tag}-${index}@example.invalid`;

function templateHeaders(file: string, expected: string[]) {
  const parsed = parseCsv(readFileSync(resolve(process.cwd(), "public/templates", file), "utf8").replace(/^\uFEFF/, ""));
  assert.deepEqual(parsed, [expected], file + " headers must match the import contract");
  return parsed[0];
}

async function main() {
  const raw = process.env.DATABASE_URL;
  assert.ok(raw, "DATABASE_URL is required");
  const local = new URL(raw);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(local.hostname), "Refusing non-local DB");
  assert.match(local.pathname, /local/i, "Refusing DB not marked local");

  templateHeaders("members-import-template.csv", [
    "first_name","middle_name","last_name","email","phone_number","alternate_phone","date_of_birth",
    "gender","marital_status","address_line","ward","district","region","preferred_locale",
    "membership_status","membership_date","baptism_status","baptism_date","ministry_interests",
  ]);
  templateHeaders("ministries-import-template.csv", [
    "name","description","ministry_type","meeting_schedule","status",
  ]);
  templateHeaders("visitors-import-template.csv", [
    "first_name","last_name","phone_number","email","visit_date","first_visit","source",
    "preferred_locale","consent_to_contact","notes",
  ]);
  templateHeaders("ministry-assignments-import-template.csv", ["member_number","email","role","start_date","notes"]);

  const { auth, databasePool } = await import("../src/lib/auth/index");
  const tag = randomUUID().replace(/-/g, "").slice(0, 16);
  const adminEmail = emailFor("admin", tag, 0);
  const password = "LocalQA!" + randomUUID() + "Aa9";
  const memberEmails = [emailFor("member", tag, 1), emailFor("member", tag, 2)];
  const visitorEmails = [emailFor("visitor", tag, 1), emailFor("visitor", tag, 2)];
  const ministryNames = ["__CSV_QA_MINISTRY_" + tag + "_A", "__CSV_QA_MINISTRY_" + tag + "_B"];
  let userId = "";
  const createdMemberIds: string[] = [];
  const createdVisitorIds: string[] = [];
  const createdMinistryIds: string[] = [];

  try {
    const created = await auth.api.createUser({
      body: { name: "FPCT Directory Import QA", email: adminEmail, password, role: "super_admin" },
    });
    userId = created.user.id;
    await databasePool.query('UPDATE public."user" SET "emailVerified"=true WHERE id=$1', [userId]);

    const signIn = await fetch(baseUrl + "/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email: adminEmail, password }),
    });
    assert.equal(signIn.status, 200, "Local QA super-admin sign-in must succeed");
    const cookies = signIn.headers.getSetCookie?.() ?? [signIn.headers.get("set-cookie") ?? ""];
    const cookie = cookies.map(x => x.split(";")[0]).filter(Boolean).join("; ");
    assert.match(cookie, /better-auth\.session_token=/);
    const sessionResponse = await fetch(baseUrl + "/api/auth/get-session", { headers: { cookie } });
    assert.equal(sessionResponse.status, 200);
    const session = await sessionResponse.json() as { user?: { id?: string; role?: string } };
    assert.equal(session.user?.id, userId);
    assert.equal(session.user?.role, "super_admin");

    const pages = [
      ["/admin/members/import", "members-import-template.csv"],
      ["/admin/ministries/import", "ministries-import-template.csv"],
      ["/admin/visitors/import", "visitors-import-template.csv"],
    ] as const;
    for (const [page, template] of pages) {
      const pageResponse = await fetch(baseUrl + page, { headers: { cookie } });
      const templateResponse = await fetch(baseUrl + "/templates/" + template);
      const pageError = pageResponse.status === 200 ? "" : (await pageResponse.text()).slice(0, 1200); assert.equal(pageResponse.status, 200, page + " must render for super-admin: " + pageError);
      assert.equal(templateResponse.status, 200, template + " must be downloadable");
    }

    async function post(path: string, rows: Record<string, unknown>[], commit: boolean) {
      const response = await fetch(baseUrl + path, {
        method: "POST",
        headers: { cookie, "content-type": "application/json", origin: baseUrl },
        body: JSON.stringify({ rows, commit }),
      });
      return {
        status: response.status,
        body: await response.json() as {
          validRows?: number; invalidRows?: number; committed?: boolean;
          errors?: Array<{ row: number; message?: string; errors?: string[] }>;
          memberNumbers?: string[]; error?: string;
        },
      };
    }

    const memberRows = [
      { firstName: "CSV Test", lastName: "Member One", email: memberEmails[0], phoneNumber: "+255 700 100 101", region: "Singida", preferredLocale: "sw", membershipStatus: "active", baptismStatus: "unknown" },
      { firstName: "CSV Test", lastName: "Member Two", email: memberEmails[1], phoneNumber: "+255 700 100 102", region: "Singida", preferredLocale: "en", membershipStatus: "active", baptismStatus: "baptized", baptismDate: "2024-06-01" },
    ];
    const memberPreview = await post("/api/members/import", memberRows, false);
    assert.equal(memberPreview.status, 200, JSON.stringify(memberPreview.body));
    assert.equal(memberPreview.body.validRows, 2);
    assert.equal(memberPreview.body.invalidRows, 0);
    assert.equal(memberPreview.body.committed, false);
    const membersBefore = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.members WHERE lower(email)=ANY($1::text[])", [memberEmails],
    );
    assert.equal(membersBefore.rows[0].count, 0, "Member preview must not write");
    const memberCommit = await post("/api/members/import", memberRows, true);
    assert.equal(memberCommit.status, 200, JSON.stringify(memberCommit.body));
    assert.equal(memberCommit.body.committed, true);
    assert.equal(memberCommit.body.validRows, 2);
    const memberDb = await databasePool.query<{ id: string; email: string; preferred_locale: string; membership_status: string; member_number: string }>(
      "SELECT id,lower(email) email,preferred_locale,membership_status,member_number FROM app.members WHERE lower(email)=ANY($1::text[]) ORDER BY email", [memberEmails],
    );
    assert.equal(memberDb.rowCount, 2);
    createdMemberIds.push(...memberDb.rows.map(x => x.id));
    assert.deepEqual(memberDb.rows.map(x => x.email), [...memberEmails].sort());
    assert.deepEqual(memberDb.rows.map(x => x.preferred_locale).sort(), ["en", "sw"]);
    assert.ok(memberDb.rows.every(x => x.membership_status === "active" && x.member_number.startsWith("ACC-")));
    const memberAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND resource='member' AND action IN ('member.created','member.bulk_imported') AND (resource_id=ANY($2::text[]) OR action='member.bulk_imported')",
      [userId, createdMemberIds],
    );
    assert.equal(memberAudit.rows[0].count, 3, "Expected per-member and batch audit events");
    const memberDuplicate = await post("/api/members/import", memberRows, false);
    assert.equal(memberDuplicate.status, 422, "Duplicate member emails must be rejected");

    const ministryRows = ministryNames.map((name, index) => ({
      name, description: "Temporary authenticated CSV import test",
      ministryType: index === 0 ? "youth" : "outreach",
      meetingSchedule: index === 0 ? "Saturday 16:00" : "Monthly",
      status: "active",
    }));
    const ministryPreview = await post("/api/ministries/import", ministryRows, false);
    assert.equal(ministryPreview.status, 200, JSON.stringify(ministryPreview.body));
    assert.equal(ministryPreview.body.validRows, 2);
    assert.equal(ministryPreview.body.invalidRows, 0);
    assert.equal(ministryPreview.body.committed, false);
    const ministriesBefore = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.ministries WHERE name=ANY($1::text[])", [ministryNames],
    );
    assert.equal(ministriesBefore.rows[0].count, 0, "Ministry preview must not write");
    const ministryCommit = await post("/api/ministries/import", ministryRows, true);
    assert.equal(ministryCommit.status, 200, JSON.stringify(ministryCommit.body));
    assert.equal(ministryCommit.body.committed, true);
    const ministryDb = await databasePool.query<{ id: string; name: string; ministry_type: string; status: string }>(
      "SELECT id,name,ministry_type,status FROM app.ministries WHERE name=ANY($1::text[]) ORDER BY name", [ministryNames],
    );
    assert.equal(ministryDb.rowCount, 2);
    createdMinistryIds.push(...ministryDb.rows.map(x => x.id));
    assert.deepEqual(ministryDb.rows.map(x => x.ministry_type).sort(), ["outreach", "youth"]);
    assert.ok(ministryDb.rows.every(x => x.status === "active"));
    const ministryAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND action='ministry.imported' AND resource='ministry' AND metadata->>'source'='csv'",
      [userId],
    );
    assert.equal(ministryAudit.rows[0].count, 1, "Expected one ministry batch audit event");
    const ministryDuplicate = await post("/api/ministries/import", ministryRows, false);
    assert.equal(ministryDuplicate.status, 422, "Duplicate ministry names must be rejected");

    const assignmentMinistryId = ministryDb.rows[0].id;
    const assignmentPage = await fetch(baseUrl + "/admin/ministries/" + assignmentMinistryId + "/import", { headers: { cookie } });
    const assignmentTemplate = await fetch(baseUrl + "/templates/ministry-assignments-import-template.csv");
    assert.equal(assignmentPage.status, 200, "Ministry assignment import page must render");
    assert.equal(assignmentTemplate.status, 200, "Ministry assignment template must be downloadable");
    const assignmentRows = [
      { memberNumber: memberDb.rows[0].member_number, role: "leader", startDate: "2026-01-01", notes: "Synthetic leader assignment QA" },
      { email: memberDb.rows[1].email, role: "member", startDate: "2026-02-01", notes: "Synthetic member assignment QA" },
    ];
    const assignmentEndpoint = "/api/ministries/" + assignmentMinistryId + "/assignments/import";
    const assignmentPreview = await post(assignmentEndpoint, assignmentRows, false);
    assert.equal(assignmentPreview.status, 200, JSON.stringify(assignmentPreview.body));
    assert.equal(assignmentPreview.body.validRows, 2);
    assert.equal(assignmentPreview.body.invalidRows, 0);
    assert.equal(assignmentPreview.body.committed, false);
    const assignmentsBefore = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.ministry_assignments WHERE ministry_id=$1", [assignmentMinistryId],
    );
    assert.equal(assignmentsBefore.rows[0].count, 0, "Assignment preview must not write");
    const assignmentCommit = await post(assignmentEndpoint, assignmentRows, true);
    assert.equal(assignmentCommit.status, 200, JSON.stringify(assignmentCommit.body));
    assert.equal(assignmentCommit.body.committed, true);
    const assignmentDb = await databasePool.query<{ member_id: string; assignment_role: string; status: string }>(
      "SELECT member_id,assignment_role,status FROM app.ministry_assignments WHERE ministry_id=$1 ORDER BY assignment_role", [assignmentMinistryId],
    );
    assert.equal(assignmentDb.rowCount, 2);
    assert.deepEqual(assignmentDb.rows.map(x => x.assignment_role), ["leader", "member"]);
    assert.ok(assignmentDb.rows.every(x => x.status === "active"));
    const assignmentAudit = await databasePool.query<{ metadata: { count: number; role_counts: Record<string, number> } }>(
      "SELECT metadata FROM app.audit_log WHERE actor_user_id=$1 AND action='ministry.assignments_imported' AND resource_id=$2",
      [userId, assignmentMinistryId],
    );
    assert.equal(assignmentAudit.rowCount, 1);
    assert.equal(assignmentAudit.rows[0].metadata.count, 2);
    assert.equal(assignmentAudit.rows[0].metadata.role_counts.leader, 1);
    assert.equal(assignmentAudit.rows[0].metadata.role_counts.member, 1);
    const assignmentDuplicate = await post(assignmentEndpoint, assignmentRows, false);
    assert.equal(assignmentDuplicate.status, 422, "Existing active assignments must be rejected");

    const visitorRows = [
      { firstName: "CSV Visitor", lastName: "Consent Yes", phoneNumber: "+255 700 200 101", email: visitorEmails[0], visitDate: "2026-12-20", firstVisit: true, source: "sunday_service", preferredLocale: "sw", consentToContact: true, notes: "Temporary import QA" },
      { firstName: "CSV Visitor", lastName: "Consent No", phoneNumber: "+255 700 200 102", email: visitorEmails[1], visitDate: "2026-12-21", firstVisit: false, source: "community_outreach", preferredLocale: "en", consentToContact: false, notes: "Temporary import QA" },
    ];
    const visitorPreview = await post("/api/visitors/import", visitorRows, false);
    assert.equal(visitorPreview.status, 200, JSON.stringify(visitorPreview.body));
    assert.equal(visitorPreview.body.validRows, 2);
    assert.equal(visitorPreview.body.invalidRows, 0);
    assert.equal(visitorPreview.body.committed, false);
    const visitorsBefore = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.visitors WHERE lower(email)=ANY($1::text[])", [visitorEmails],
    );
    assert.equal(visitorsBefore.rows[0].count, 0, "Visitor preview must not write");
    const visitorCommit = await post("/api/visitors/import", visitorRows, true);
    assert.equal(visitorCommit.status, 200, JSON.stringify(visitorCommit.body));
    assert.equal(visitorCommit.body.committed, true);
    const visitorDb = await databasePool.query<{ id: string; email: string; consent_to_contact: boolean; first_visit: boolean; preferred_locale: string; status: string }>(
      "SELECT id,lower(email) email,consent_to_contact,first_visit,preferred_locale,status FROM app.visitors WHERE lower(email)=ANY($1::text[]) ORDER BY email", [visitorEmails],
    );
    assert.equal(visitorDb.rowCount, 2);
    createdVisitorIds.push(...visitorDb.rows.map(x => x.id));
    assert.deepEqual(visitorDb.rows.map(x => x.email), [...visitorEmails].sort());
    assert.equal(visitorDb.rows.filter(x => x.consent_to_contact).length, 1);
    assert.equal(visitorDb.rows.filter(x => !x.consent_to_contact).length, 1);
    assert.deepEqual(visitorDb.rows.map(x => x.preferred_locale).sort(), ["en", "sw"]);
    assert.ok(visitorDb.rows.every(x => x.status === "new"));
    const visitorAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND action='visitor.bulk_imported' AND resource='visitor' AND metadata->>'contact_consent_default'='false'",
      [userId],
    );
    assert.equal(visitorAudit.rows[0].count, 1, "Expected visitor batch audit and consent default metadata");
    const visitorDuplicate = await post("/api/visitors/import", visitorRows, false);
    assert.equal(visitorDuplicate.status, 422, "Duplicate visitor emails must be rejected");

    console.log("PASS: authenticated member/ministry/visitor/assignment import pages and templates; preview without writes; commit; direct PostgreSQL result checks; member per-record + batch audit; ministry/visitor/assignment batch audit; duplicate rejection; visitor consent preservation; unique ministry leader.");
    console.log("VERIFIED_DIRECTORY_IMPORTS", JSON.stringify({
      members: memberDb.rows.map(x => ({ memberNumber: x.member_number, locale: x.preferred_locale, status: x.membership_status })),
      ministries: ministryDb.rows.map(x => ({ name: x.name, type: x.ministry_type, status: x.status })),
      assignments: assignmentDb.rows.map(x => ({ role: x.assignment_role, status: x.status })),
      visitors: visitorDb.rows.map(x => ({ email: x.email, consent: x.consent_to_contact, firstVisit: x.first_visit, locale: x.preferred_locale, status: x.status })),
    }));
  } finally {
    if (userId) {
      const migrationRaw = process.env.DATABASE_MIGRATION_URL;
      assert.ok(migrationRaw, "DATABASE_MIGRATION_URL required for local test cleanup");
      const migrationUrl = new URL(migrationRaw);
      assert.ok(["127.0.0.1", "localhost", "::1"].includes(migrationUrl.hostname), "Refusing non-local cleanup");
      assert.match(migrationUrl.pathname, /local/i, "Refusing non-local migration DB");
      const migrationPool = new Pool({ connectionString: migrationRaw, ssl: false, max: 1 });
      try {
        await migrationPool.query("BEGIN");
        await migrationPool.query(
          "DELETE FROM app.audit_log WHERE actor_user_id=$1 OR resource_id=ANY($2::text[])",
          [userId, [...createdMemberIds, ...createdMinistryIds, ...createdVisitorIds]],
        );
        await migrationPool.query("DELETE FROM app.ministry_assignments WHERE ministry_id=ANY($1::uuid[])", [createdMinistryIds]);
        await migrationPool.query("DELETE FROM app.members WHERE id=ANY($1::uuid[])", [createdMemberIds]);
        await migrationPool.query("DELETE FROM app.visitors WHERE id=ANY($1::uuid[])", [createdVisitorIds]);
        await migrationPool.query("DELETE FROM app.ministries WHERE id=ANY($1::uuid[])", [createdMinistryIds]);
        await migrationPool.query("COMMIT");
      } catch (error) {
        await migrationPool.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
      await databasePool.query('DELETE FROM public."session" WHERE "userId"=$1', [userId]);
      await databasePool.query('DELETE FROM public."account" WHERE "userId"=$1', [userId]);
      await databasePool.query('DELETE FROM public."user" WHERE id=$1', [userId]);
      const remaining = await migrationPool.query(
        "SELECT (SELECT count(*) FROM public.\"user\" WHERE id=$1)::int AS users,(SELECT count(*) FROM app.members WHERE lower(email)=ANY($2::text[]))::int AS members,(SELECT count(*) FROM app.visitors WHERE lower(email)=ANY($3::text[]))::int AS visitors,(SELECT count(*) FROM app.ministries WHERE name=ANY($4::text[]))::int AS ministries,(SELECT count(*) FROM app.audit_log WHERE actor_user_id=$1)::int AS audit",
        [userId, memberEmails, visitorEmails, ministryNames],
      );
      assert.deepEqual(remaining.rows[0], { users: 0, members: 0, visitors: 0, ministries: 0, audit: 0 });
      const remainingAssignments = await migrationPool.query("SELECT count(*)::int AS count FROM app.ministry_assignments WHERE ministry_id=ANY($1::uuid[])", [createdMinistryIds]);
      assert.equal(remainingAssignments.rows[0].count, 0, "Temporary ministry assignments must be removed");
      console.log("CLEANUP_PASS", JSON.stringify({ ...remaining.rows[0], assignments: remainingAssignments.rows[0].count }));
      await migrationPool.end();
    }
    await databasePool.end();
  }
}

main().catch(error => {
  console.error("AUTHENTICATED_DIRECTORY_IMPORT_TEST_FAILED", error);
  process.exitCode = 1;
});
