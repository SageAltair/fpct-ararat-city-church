import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { Pool } from "pg";
import { parseCsv } from "../src/lib/csv-parser";

dotenv.config({ path: ".env.local", quiet: true });

const baseUrl = "http://localhost:3000";
const aliases: Record<string, string> = {
  record_type: "recordType", event_type: "eventType", starts_at: "startsAt",
  ends_at: "endsAt", registration_required: "registrationRequired",
  content_type: "contentType", sermon_date: "sermonDate", title_sw: "titleSw",
  audio_url: "audioUrl", video_url: "videoUrl",
};

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
function makeCsv(headers: string[], rows: Record<string, unknown>[]) {
  return [headers, ...rows.map(row => headers.map(key => row[key] ?? ""))]
    .map(row => row.map(csvCell).join(",")).join("\r\n");
}
function mapCsv(csv: string, domain: "attendance" | "content") {
  const parsed = parseCsv(csv);
  assert.ok(parsed.length > 1, "CSV must contain data rows");
  const headers = parsed[0].map(value => {
    const key = value.trim().toLowerCase();
    if (domain === "attendance") {
      const attendanceAliases: Record<string, string> = {
        member_number: "memberNumber", visitor_number: "visitorNumber",
        attendee_name: "attendeeName",
      };
      return attendanceAliases[key] ?? key;
    }
    return aliases[key] ?? key;
  });
  assert.equal(new Set(headers).size, headers.length, "CSV headers must be unique");
  return parsed.slice(1).map((line, index) => {
    assert.equal(line.length, headers.length, "CSV row " + (index + 2) + " column count");
    const row: Record<string, string> = {};
    headers.forEach((key, i) => row[key] = line[i].trim());
    return row;
  });
}
async function main() {
  const rawUrl = process.env.DATABASE_URL;
  assert.ok(rawUrl, "DATABASE_URL missing from .env.local");
  const dbUrl = new URL(rawUrl);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(dbUrl.hostname),
    "Refusing to test a non-local database host: " + dbUrl.hostname);
  assert.match(dbUrl.pathname, /local/i, "Refusing a database not explicitly marked local");

  const { auth, databasePool } = await import("../src/lib/auth/index");
  const tag = randomUUID();
  const email = "fpct-import-e2e-" + tag + "@example.invalid";
  const password = "LocalQA!" + randomUUID() + "Aa9";
  const attendanceNames = ["QA E2E Attendance Guest A " + tag, "QA E2E Attendance Guest B " + tag];
  const eventTitle = "QA E2E CSV Event " + tag;
  const publicationTitles = ["QA E2E CSV Publication SW " + tag, "QA E2E CSV Publication EN " + tag];
  let userId = "";
  let sessionId = "";

  try {
    const sessionResult = await databasePool.query<{ id: string; status: string }>(
      "SELECT id,status FROM app.attendance_sessions WHERE session_number='ACC-A-000010' LIMIT 1",
    );
    assert.equal(sessionResult.rowCount, 1, "Expected the existing QA attendance session");
    sessionId = sessionResult.rows[0].id;
    assert.equal(sessionResult.rows[0].status, "open", "QA attendance session must be open");

    const created = await auth.api.createUser({
      body: { name: "FPCT Local CSV Import QA", email, password, role: "super_admin" },
    });
    userId = created.user.id;
    await databasePool.query('UPDATE public."user" SET "emailVerified"=true WHERE id=$1', [userId]);

    const signIn = await fetch(baseUrl + "/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(signIn.status, 200, "Temporary local super-admin sign-in must succeed");
    const cookies = signIn.headers.getSetCookie?.() ?? [signIn.headers.get("set-cookie") ?? ""];
    const cookie = cookies.map(value => value.split(";")[0]).filter(Boolean).join("; ");
    assert.match(cookie, /better-auth\.session_token=/, "Sign-in must issue the Better Auth session cookie");

    const sessionCheck = await fetch(baseUrl + "/api/auth/get-session", { headers: { cookie } });
    assert.equal(sessionCheck.status, 200);
    const signedIn = await sessionCheck.json() as { user?: { id?: string; role?: string } };
    assert.equal(signedIn.user?.id, userId, "HTTP session must resolve to the temporary test user");
    assert.equal(signedIn.user?.role, "super_admin");

    const attendancePage = await fetch(baseUrl + "/admin/attendance/" + sessionId + "/import", { headers: { cookie } });
    const contentPage = await fetch(baseUrl + "/admin/content/import", { headers: { cookie } });
    const attendanceTemplateResponse = await fetch(baseUrl + "/templates/attendance-import-template.csv");
    const contentTemplateResponse = await fetch(baseUrl + "/templates/published-content-import-template.csv");
    assert.equal(attendancePage.status, 200, "Authenticated attendance import page must render");
    assert.equal(contentPage.status, 200, "Authenticated content import page must render");
    assert.equal(attendanceTemplateResponse.status, 200, "Attendance CSV template must be downloadable");
    assert.equal(contentTemplateResponse.status, 200, "Content CSV template must be downloadable");

    const post = async (path: string, rows: Record<string, string>[], commit: boolean) => {
      const response = await fetch(baseUrl + path, {
        method: "POST",
        headers: { cookie, "content-type": "application/json", origin: baseUrl },
        body: JSON.stringify({ rows, commit }),
      });
      return { status: response.status, body: await response.json() as {
        validRows?: number; invalidRows?: number; committed?: boolean;
        errors?: Array<{ row: number; message: string }>; error?: string;
      } };
    };

    // Exercise the same CSV parser and header-to-field mapping used by the UI.
    const attendanceTemplate = parseCsv(
      (await import("node:fs")).readFileSync("public/templates/attendance-import-template.csv", "utf8"),
    )[0];
    const attendanceCsv = makeCsv(attendanceTemplate, attendanceNames.map(attendee_name => ({ attendee_name })));
    const attendanceRows = mapCsv(attendanceCsv, "attendance");
    const attendancePath = "/api/attendance/" + sessionId + "/import";

    const attendancePreview = await post(attendancePath, attendanceRows, false);
    assert.equal(attendancePreview.status, 200, JSON.stringify(attendancePreview.body));
    assert.equal(attendancePreview.body.validRows, 2);
    assert.equal(attendancePreview.body.invalidRows, 0);
    assert.equal(attendancePreview.body.committed, false);
    const beforeAttendance = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.attendance_records WHERE session_id=$1 AND attendee_name=ANY($2::text[])",
      [sessionId, attendanceNames],
    );
    assert.equal(beforeAttendance.rows[0].count, 0, "Attendance preview must not write rows");

    const attendanceCommit = await post(attendancePath, attendanceRows, true);
    assert.equal(attendanceCommit.status, 200, JSON.stringify(attendanceCommit.body));
    assert.equal(attendanceCommit.body.committed, true);
    const attendanceDb = await databasePool.query<{ attendee_name: string; check_in_method: string }>(
      "SELECT attendee_name,check_in_method FROM app.attendance_records WHERE session_id=$1 AND attendee_name=ANY($2::text[]) ORDER BY attendee_name",
      [sessionId, attendanceNames],
    );
    assert.equal(attendanceDb.rowCount, 2, "Both attendance rows must exist in the local DB");
    assert.ok(attendanceDb.rows.every(row => row.check_in_method === "import"));
    const attendanceAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND action='attendance.imported' AND resource_id=$2",
      [userId, sessionId],
    );
    assert.equal(attendanceAudit.rows[0].count, 1, "Attendance import audit entry must exist");

    const attendanceDuplicate = await post(attendancePath, attendanceRows, false);
    assert.equal(attendanceDuplicate.status, 422, "Re-imported attendance must be rejected");
    assert.equal(attendanceDuplicate.body.invalidRows, 2);
    const attendanceAfterDuplicate = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.attendance_records WHERE session_id=$1 AND attendee_name=ANY($2::text[])",
      [sessionId, attendanceNames],
    );
    assert.equal(attendanceAfterDuplicate.rows[0].count, 2, "Duplicate preview must not add attendance rows");

    const contentTemplate = parseCsv(
      (await import("node:fs")).readFileSync("public/templates/published-content-import-template.csv", "utf8").replace(/^\uFEFF/, ""),
    )[0];
    const contentCsv = makeCsv(contentTemplate, [
      {
        record_type: "event", title: eventTitle, status: "draft", event_type: "general",
        starts_at: "2027-02-10 10:30", location: "Singida", description: "Temporary authenticated CSV import test",
        registration_required: "false", capacity: "50",
      },
      {
        record_type: "publication", title: publicationTitles[0], status: "draft",
        content_type: "devotional", language: "sw", sermon_date: "2026-12-23",
        preacher: "FPCT Local CSV QA", summary: "Temporary Kiswahili publication import test",
        content: "QA-only content. Not intended for publication.",
      },
      {
        record_type: "publication", title: publicationTitles[1], status: "draft",
        content_type: "devotional", language: "en", sermon_date: "2026-12-23",
        preacher: "FPCT Local CSV QA", summary: "Temporary English publication import test",
        content: "QA-only content. Not intended for publication.",
      },
    ]);
    const contentRows = mapCsv(contentCsv, "content");
    const contentPreview = await post("/api/content/import", contentRows, false);
    assert.equal(contentPreview.status, 200, JSON.stringify(contentPreview.body));
    assert.equal(contentPreview.body.validRows, 3);
    assert.equal(contentPreview.body.invalidRows, 0);
    assert.equal(contentPreview.body.committed, false);
    const beforeContent = await databasePool.query(
      "SELECT (SELECT count(*) FROM app.church_events WHERE title=$1) + (SELECT count(*) FROM app.sermons WHERE title=ANY($2::text[])) AS count",
      [eventTitle, publicationTitles],
    );
    assert.equal(Number(beforeContent.rows[0].count), 0, "Content preview must not write rows");

    const contentCommit = await post("/api/content/import", contentRows, true);
    assert.equal(contentCommit.status, 200, JSON.stringify(contentCommit.body));
    assert.equal(contentCommit.body.committed, true);
    const eventDb = await databasePool.query<{ title: string; status: string }>(
      "SELECT title,status FROM app.church_events WHERE title=$1",
      [eventTitle],
    );
    assert.equal(eventDb.rowCount, 1);
    assert.equal(eventDb.rows[0].status, "draft", "Imported event must remain a draft");
    const publicationsDb = await databasePool.query<{ title: string; language: string; status: string }>(
      "SELECT title,language,status FROM app.sermons WHERE title=ANY($1::text[]) ORDER BY language",
      [publicationTitles],
    );
    assert.equal(publicationsDb.rowCount, 2);
    assert.deepEqual(publicationsDb.rows.map(row => row.language).sort(), ["en", "sw"]);
    assert.ok(publicationsDb.rows.every(row => row.status === "draft"), "Imported publications must remain drafts");
    const contentAudit = await databasePool.query(
      "SELECT action,count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND action IN ('event.imported','content.imported') GROUP BY action ORDER BY action",
      [userId],
    );
    assert.deepEqual(contentAudit.rows, [
      { action: "content.imported", count: 2 },
      { action: "event.imported", count: 1 },
    ]);

    const contentDuplicate = await post("/api/content/import", contentRows, false);
    assert.equal(contentDuplicate.status, 422, "Re-imported content must be rejected");
    assert.ok((contentDuplicate.body.invalidRows ?? 0) >= 1);
    const contentAfterDuplicate = await databasePool.query(
      "SELECT (SELECT count(*) FROM app.church_events WHERE title=$1) + (SELECT count(*) FROM app.sermons WHERE title=ANY($2::text[])) AS count",
      [eventTitle, publicationTitles],
    );
    assert.equal(Number(contentAfterDuplicate.rows[0].count), 3, "Duplicate preview must not add content rows");

    console.log("PASS: authenticated local super-admin HTTP session; attendance CSV parser + preview + commit + DB rows + audit + duplicate rejection; content CSV parser + mixed event/publication preview + commit + DB rows + draft defaults + bilingual languages + audit + duplicate rejection.");
    console.log("VERIFIED_COUNTS", JSON.stringify({ attendance: attendanceDb.rowCount, events: eventDb.rowCount, publications: publicationsDb.rowCount }));
  } finally {
    if (userId) {
      // The application DB role intentionally cannot delete records. Use the
      // separately configured local migration role only for QA fixture cleanup.
      const migrationRaw = process.env.DATABASE_MIGRATION_URL;
      assert.ok(migrationRaw, "DATABASE_MIGRATION_URL is required for local QA cleanup");
      const migrationUrl = new URL(migrationRaw);
      assert.ok(["127.0.0.1", "localhost", "::1"].includes(migrationUrl.hostname),
        "Refusing to clean up a non-local database");
      assert.match(migrationUrl.pathname, /local/i, "Refusing a non-local migration database");
      const migrationPool = new Pool({ connectionString: migrationRaw, ssl: false, max: 1 });
      try {
        await migrationPool.query("BEGIN");
        await migrationPool.query("DELETE FROM app.audit_log WHERE actor_user_id=$1", [userId]);
        if (sessionId) {
          await migrationPool.query(
            "DELETE FROM app.attendance_records WHERE session_id=$1 AND attendee_name=ANY($2::text[])",
            [sessionId, attendanceNames],
          );
        }
        await migrationPool.query("DELETE FROM app.church_events WHERE title=$1", [eventTitle]);
        await migrationPool.query("DELETE FROM app.sermons WHERE title=ANY($1::text[])", [publicationTitles]);
        await migrationPool.query("COMMIT");
      } catch (error) {
        await migrationPool.query("ROLLBACK").catch(() => undefined);
        throw error;
      }

      await databasePool.query('DELETE FROM public."session" WHERE "userId"=$1', [userId]);
      await databasePool.query('DELETE FROM public."account" WHERE "userId"=$1', [userId]);
      await databasePool.query('DELETE FROM public."user" WHERE id=$1', [userId]);
      const remaining = await migrationPool.query(
        "SELECT (SELECT count(*) FROM public.\"user\" WHERE id=$1)::int AS users, (SELECT count(*) FROM public.\"session\" WHERE \"userId\"=$1)::int AS sessions, (SELECT count(*) FROM public.\"account\" WHERE \"userId\"=$1)::int AS accounts, (SELECT count(*) FROM app.attendance_records WHERE session_id=$2 AND attendee_name=ANY($3::text[]))::int AS attendance, (SELECT count(*) FROM app.church_events WHERE title=$4)::int AS events, (SELECT count(*) FROM app.sermons WHERE title=ANY($5::text[]))::int AS publications, (SELECT count(*) FROM app.audit_log WHERE actor_user_id=$1)::int AS audit",
        [userId, sessionId || null, attendanceNames, eventTitle, publicationTitles],
      );
      assert.deepEqual(remaining.rows[0], { users: 0, sessions: 0, accounts: 0, attendance: 0, events: 0, publications: 0, audit: 0 },
        "Temporary test identity, records and audit entries must be removed");
      console.log("CLEANUP_PASS", JSON.stringify(remaining.rows[0]));
      await migrationPool.end();
    }
    await databasePool.end();
  }
}
main().catch(error => {
  console.error("AUTHENTICATED_IMPORT_TEST_FAILED", error);
  process.exitCode = 1;
});
