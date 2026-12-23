import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { Pool } from "pg";
dotenv.config({ path: ".env.local", quiet: true });

async function main() {
  const rawUrl = process.env.DATABASE_URL;
  assert.ok(rawUrl, "DATABASE_URL is required");
  const appUrl = new URL(rawUrl);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(appUrl.hostname), "Refusing non-local application DB");
  assert.match(appUrl.pathname, /local/i, "Database name must be explicitly local");
  const migrationRaw = process.env.DATABASE_MIGRATION_URL;
  assert.ok(migrationRaw, "DATABASE_MIGRATION_URL required for cleanup");
  const migrationUrl = new URL(migrationRaw);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(migrationUrl.hostname), "Refusing non-local cleanup DB");
  assert.match(migrationUrl.pathname, /local/i, "Cleanup database must be explicitly local");

  const { auth, databasePool } = await import("../src/lib/auth/index");
  const migrationPool = new Pool({ connectionString: migrationRaw, ssl: false, max: 1 });
  const tag = randomUUID();
  const email = "fpct-care-events-e2e-" + tag + "@example.invalid";
  const password = "LocalQA!" + randomUUID() + "Aa9";
  const eventTitle = "QA Registration Workflow " + tag;
  const visitorEmail = "qa-visitor-" + tag + "@example.invalid";
  const attendeeA = "QA Event Attendee A " + tag;
  const attendeeB = "QA Event Attendee B " + tag;
  let userId = "";
  let eventId = "";
  let visitorId = "";
  try {
    const created = await auth.api.createUser({
      body: { name: "FPCT Local Workflow QA", email, password, role: "super_admin" },
    });
    userId = created.user.id;
    await databasePool.query('UPDATE public."user" SET "emailVerified"=true WHERE id=$1', [userId]);
    const baseUrl = "http://localhost:3000";
    const signIn = await fetch(baseUrl + "/api/auth/sign-in/email", {
      method: "POST", headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(signIn.status, 200, "Temporary local super-admin sign-in");
    const cookies = signIn.headers.getSetCookie?.() ?? [signIn.headers.get("set-cookie") ?? ""];
    const cookie = cookies.map(value => value.split(";")[0]).filter(Boolean).join("; ");
    assert.match(cookie, /better-auth\.session_token=/);
    const session = await fetch(baseUrl + "/api/auth/get-session", { headers: { cookie } });
    assert.equal(session.status, 200);
    const sessionBody = await session.json() as { user?: { id?: string; role?: string } };
    assert.equal(sessionBody.user?.id, userId);
    assert.equal(sessionBody.user?.role, "super_admin");

    type ApiResponse = { event?: { id: string }; visitor?: { id: string }; registration?: { id: string; status: string }; error?: string };
    const adminPost = async (path: string, body: unknown) => {
      const response = await fetch(baseUrl + path, {
        method: "POST", headers: { cookie, "content-type": "application/json", origin: baseUrl },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() as ApiResponse };
    };
    const adminPatch = async (path: string, body: unknown) => {
      const response = await fetch(baseUrl + path, {
        method: "PATCH", headers: { cookie, "content-type": "application/json", origin: baseUrl },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() as ApiResponse };
    };

    // Create a draft through the real API. Publish it directly only in the local QA DB
    // to avoid triggering production-style member notifications during this test.
    const eventCreate = await adminPost("/api/events", {
      title: eventTitle, description: "Synthetic local workflow test", eventType: "general",
      location: "Singida", startsAt: "2027-03-15T08:00:00.000Z",
      registrationRequired: true, capacity: 3, status: "draft",
    });
    assert.equal(eventCreate.status, 201, JSON.stringify(eventCreate.body));
    assert.ok(eventCreate.body.event, "Event create response must include event");
    eventId = eventCreate.body.event.id;
    await migrationPool.query("UPDATE app.church_events SET status='published' WHERE id=$1", [eventId]);
    const eventPage = await fetch(baseUrl + "/admin/content/events/" + eventId, { headers: { cookie } });
    assert.equal(eventPage.status, 200, "Event registration management page must render");

    const anonymousRoster = await fetch(baseUrl + "/api/events/" + eventId + "/registrations");
    assert.equal(anonymousRoster.status, 401, "Event registration roster must require authentication");
    const publicRegister = async (name: string, phone: string, attendeeEmail: string) => fetch(
      baseUrl + "/api/public/events/" + eventId + "/registrations",
      { method: "POST", headers: { "content-type": "application/json", origin: baseUrl },
        body: JSON.stringify({ name, phone, email: attendeeEmail }) },
    );
    const registrationA = await publicRegister(attendeeA, "+255700000001", "");
    assert.equal(registrationA.status, 201, await registrationA.clone().text());
    const registrationAData = await registrationA.json() as { registration: { id: string; status: string } };
    assert.equal(registrationAData.registration.status, "registered");
    const duplicate = await publicRegister(attendeeA, "+255700000001", "");
    assert.equal(duplicate.status, 409, "Duplicate attendee registration must be rejected");
    const registrationB = await publicRegister(attendeeB, "", "qa-attendee-" + tag + "@example.invalid");
    assert.equal(registrationB.status, 201, await registrationB.clone().text());
    const registrationBData = await registrationB.json() as { registration: { id: string; status: string } };

    const roster = await fetch(baseUrl + "/api/events/" + eventId + "/registrations", { headers: { cookie } });
    assert.equal(roster.status, 200);
    const rosterData = await roster.json() as { total: number; registrations: Array<{ id: string; status: string }> };
    assert.equal(rosterData.total, 2);
    assert.equal(rosterData.registrations.length, 2);
    const attended = await adminPatch("/api/events/" + eventId + "/registrations", {
      registrationId: registrationAData.registration.id, status: "attended",
    });
    assert.equal(attended.status, 200, JSON.stringify(attended.body));
    assert.ok(attended.body.registration, "Attended update must return registration");
    assert.equal(attended.body.registration.status, "attended");
    const invalidTransition = await adminPatch("/api/events/" + eventId + "/registrations", {
      registrationId: registrationAData.registration.id, status: "cancelled",
    });
    assert.equal(invalidTransition.status, 409, "Attended registration cannot be cancelled through an invalid transition");
    const cancelled = await adminPatch("/api/events/" + eventId + "/registrations", {
      registrationId: registrationBData.registration.id, status: "cancelled",
    });
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.ok(cancelled.body.registration, "Cancellation must return registration");
    assert.equal(cancelled.body.registration.status, "cancelled");

    const visitorCreate = await adminPost("/api/visitors", {
      firstName: "QA", lastName: "Visitor " + tag, phoneNumber: "+255700000002",
      email: visitorEmail, visitDate: "2026-12-23", firstVisit: true,
      source: "community_outreach", preferredLocale: "sw", consentToContact: false,
    });
    assert.equal(visitorCreate.status, 201, JSON.stringify(visitorCreate.body));
    assert.ok(visitorCreate.body.visitor, "Visitor create response must include visitor");
    visitorId = visitorCreate.body.visitor.id;
    const visitorPage = await fetch(baseUrl + "/admin/visitors/" + visitorId, { headers: { cookie } });
    assert.equal(visitorPage.status, 200, "Visitor follow-up timeline page must render");

    const followUpPath = "/api/visitors/" + visitorId + "/follow-ups";
    const noConsentPhone = await adminPost(followUpPath, {
      channel: "phone", outcome: "reached", summary: "Should be blocked without consent",
      nextFollowUpAt: "2026-12-24",
    });
    assert.equal(noConsentPhone.status, 409, "Phone follow-up must require consent");
    const inPerson = await adminPost(followUpPath, {
      channel: "in_person", outcome: "invited", summary: "Invited to next Sunday service",
      nextFollowUpAt: "2026-12-22",
    });
    assert.equal(inPerson.status, 201, JSON.stringify(inPerson.body));

    const consent = await adminPatch("/api/visitors/" + visitorId, { consentToContact: true });
    assert.equal(consent.status, 200, JSON.stringify(consent.body));
    const phoneFollowUp = await adminPost(followUpPath, {
      channel: "phone", outcome: "reached", summary: "Called with permission and agreed next step",
      nextFollowUpAt: "2026-12-22",
    });
    assert.equal(phoneFollowUp.status, 201, JSON.stringify(phoneFollowUp.body));

    const visitorRead = await fetch(baseUrl + "/api/visitors/" + visitorId, { headers: { cookie } });
    assert.equal(visitorRead.status, 200);
    const visitorData = await visitorRead.json() as { visitor: { status: string; consent_to_contact: boolean; next_follow_up_at: string; follow_ups: Array<{ channel: string }> } };
    assert.equal(visitorData.visitor.status, "contacted");
    assert.equal(visitorData.visitor.consent_to_contact, true);
    assert.equal(visitorData.visitor.next_follow_up_at, "2026-12-22");
    assert.equal(visitorData.visitor.follow_ups.length, 2);
    assert.deepEqual(visitorData.visitor.follow_ups.map(x => x.channel).sort(), ["in_person", "phone"]);

    const dueList = await fetch(baseUrl + "/api/visitors?followUp=due", { headers: { cookie } });
    assert.equal(dueList.status, 200);
    const dueData = await dueList.json() as { visitors: Array<{ id: string }> };
    assert.ok(dueData.visitors.some(x => x.id === visitorId), "Overdue follow-up must appear in due queue");

    const audit = await databasePool.query<{ action: string; count: number }>(
      "SELECT action,count(*)::int AS count FROM app.audit_log WHERE resource_id=ANY($1::text[]) GROUP BY action ORDER BY action",
      [[eventId, visitorId]],
    );
    const auditCounts = Object.fromEntries(audit.rows.map(x => [x.action, x.count]));
    assert.equal(auditCounts["event.registration_created"], 2);
    assert.equal(auditCounts["event.registration_updated"], 2);
    assert.equal(auditCounts["visitor.created"], 1);
    assert.equal(auditCounts["visitor.follow_up_added"], 2);
    assert.equal(auditCounts["visitor.updated"], 1);

    console.log("PASS: authenticated event management page and protected roster; public registration; duplicate rejection; attendee status transitions; visitor creation; consent-gated contact; in-person follow-up without consent; follow-up history; due queue; audit trail.");
    console.log("VERIFIED_WORKFLOWS", JSON.stringify({
      registrations: [{ id: registrationAData.registration.id, status: "attended" }, { id: registrationBData.registration.id, status: "cancelled" }],
      visitor: { status: visitorData.visitor.status, consent: visitorData.visitor.consent_to_contact, followUps: visitorData.visitor.follow_ups.map(x => x.channel), nextFollowUp: visitorData.visitor.next_follow_up_at },
      audit: auditCounts,
    }));
  } finally {
    if (userId) {
      await migrationPool.query("BEGIN");
      try {
        if (eventId) {
          await migrationPool.query("DELETE FROM app.audit_log WHERE resource='church_event' AND resource_id=$1", [eventId]);
          await migrationPool.query("DELETE FROM app.event_waitlist WHERE event_id=$1", [eventId]);
          await migrationPool.query("DELETE FROM app.event_registrations WHERE event_id=$1", [eventId]);
          await migrationPool.query("DELETE FROM app.church_events WHERE id=$1", [eventId]);
        }
        if (visitorId) {
          await migrationPool.query("DELETE FROM app.audit_log WHERE resource='visitor' AND resource_id=$1", [visitorId]);
          await migrationPool.query("DELETE FROM app.visitor_follow_ups WHERE visitor_id=$1", [visitorId]);
          await migrationPool.query("DELETE FROM app.visitors WHERE id=$1", [visitorId]);
        }
        await migrationPool.query("DELETE FROM app.audit_log WHERE actor_user_id=$1", [userId]);
        await migrationPool.query('DELETE FROM public."session" WHERE "userId"=$1', [userId]);
        await migrationPool.query('DELETE FROM public."account" WHERE "userId"=$1', [userId]);
        await migrationPool.query('DELETE FROM public."user" WHERE id=$1', [userId]);
        await migrationPool.query("COMMIT");
      } catch (error) {
        await migrationPool.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
      const remaining = await migrationPool.query(
        "SELECT (SELECT count(*) FROM public.\"user\" WHERE id=$1)::int users,(SELECT count(*) FROM app.church_events WHERE id=$2)::int events,(SELECT count(*) FROM app.event_registrations WHERE event_id=$2)::int registrations,(SELECT count(*) FROM app.visitors WHERE id=$3)::int visitors,(SELECT count(*) FROM app.visitor_follow_ups WHERE visitor_id=$3)::int follow_ups,(SELECT count(*) FROM app.audit_log WHERE actor_user_id=$1 OR resource_id=ANY($4::text[]))::int audit",
        [userId, eventId || null, visitorId || null, [eventId, visitorId].filter(Boolean)],
      );
      assert.deepEqual(remaining.rows[0], { users: 0, events: 0, registrations: 0, visitors: 0, follow_ups: 0, audit: 0 });
      console.log("CLEANUP_PASS", JSON.stringify(remaining.rows[0]));
    }
    await migrationPool.end();
    await databasePool.end();
  }
}
main().catch(error => { console.error("AUTHENTICATED_WORKFLOW_TEST_FAILED", error); process.exitCode = 1; });
