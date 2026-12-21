import { config } from "dotenv";
import { Pool } from "pg";

async function main() {
  config({ path: ".env.local", override: true });
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  if (!migrationUrl) throw new Error("DATABASE_MIGRATION_URL is required.");
  const host = new URL(migrationUrl).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") throw new Error("This destructive fixture test is restricted to the local database.");
  const adminPool = new Pool({ connectionString: migrationUrl, max: 1 });
  const { processEventWaitlistPromotions } = await import("../src/modules/events/infrastructure/waitlist");
  const { registerForEvent } = await import("../src/modules/events/infrastructure/repository");
  const eventIdResult = await adminPool.query(
    `INSERT INTO app.church_events(title,event_type,starts_at,registration_required,capacity,status)
     VALUES('Waitlist smoke test','general',now()+interval '2 days',true,2,'published') RETURNING id`,
  );
  const eventId = eventIdResult.rows[0].id;
  let registrationId: string | null = null;
  let firstId: string | null = null;
  let secondId: string | null = null;
  try {
    const registration = await adminPool.query(
      "INSERT INTO app.event_registrations(event_id,attendee_name) VALUES($1,'Capacity holder') RETURNING id",
      [eventId],
    );
    registrationId = registration.rows[0].id;
    const first = await adminPool.query("INSERT INTO app.event_waitlist(event_id,attendee_name,phone_number) VALUES($1,'First in queue','255700000001') RETURNING id", [eventId]);
    firstId = first.rows[0].id;
    let duplicateBlocked = false;
    try { await registerForEvent(eventId,{name:"First in queue",phone:"255700000001"},null); }
    catch (error) { duplicateBlocked = error instanceof Error && error.message === "EVENT_ALREADY_REGISTERED"; }
    if (!duplicateBlocked) throw new Error("Registration bypassed an active waitlist entry.");
    await adminPool.query("UPDATE app.church_events SET capacity=1 WHERE id=$1", [eventId]);
    const second = await adminPool.query("INSERT INTO app.event_waitlist(event_id,attendee_name) VALUES($1,'Second in queue') RETURNING id", [eventId]);
    secondId = second.rows[0].id;
    await adminPool.query("UPDATE app.event_registrations SET status='cancelled' WHERE id=$1", [registrationId]);
    await processEventWaitlistPromotions();
    const firstOffer = await adminPool.query("SELECT status,offer_expires_at FROM app.event_waitlist WHERE id=$1", [firstId]);
    const secondWaiting = await adminPool.query("SELECT status FROM app.event_waitlist WHERE id=$1", [secondId]);
    if (firstOffer.rows[0]?.status !== "offered" || secondWaiting.rows[0]?.status !== "waiting") throw new Error("FIFO promotion failed.");
    const hours = (new Date(firstOffer.rows[0].offer_expires_at).getTime() - Date.now()) / 3600000;
    if (hours < 23.9 || hours > 24.1) throw new Error("Offer expiry is not 24 hours.");
    await adminPool.query("UPDATE app.event_waitlist SET offer_expires_at=now()-interval '1 minute' WHERE id=$1", [firstId]);
    await processEventWaitlistPromotions();
    const expired = await adminPool.query("SELECT status FROM app.event_waitlist WHERE id=$1", [firstId]);
    const promoted = await adminPool.query("SELECT status,offer_expires_at FROM app.event_waitlist WHERE id=$1", [secondId]);
    if (expired.rows[0]?.status !== "expired" || promoted.rows[0]?.status !== "offered") throw new Error("Expired offer was not released to the next person.");
    console.log("PASS: FIFO promotion, 24-hour offer expiry, and next-person promotion.");
  } finally {
    await adminPool.query("DELETE FROM app.event_waitlist WHERE event_id=$1", [eventId]);
    await adminPool.query("DELETE FROM app.event_registrations WHERE event_id=$1", [eventId]);
    await adminPool.query("DELETE FROM app.church_events WHERE id=$1", [eventId]);
    await adminPool.end();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
