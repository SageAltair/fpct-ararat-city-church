import { databasePool } from "@/lib/auth";
import { promoteAfterRegistrationCancellation } from "./waitlist";

export async function listEventRegistrations(id: string, limit = 100, offset = 0) {
  const result = await databasePool.query(
    "SELECT id,attendee_name,phone_number,email,status,created_at FROM app.event_registrations WHERE event_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3",
    [id, Math.min(Math.max(limit, 1), 100), Math.max(offset, 0)],
  );
  return result.rows;
}

export async function countEventRegistrations(id: string) {
  const result = await databasePool.query(
    "SELECT count(*)::int AS total FROM app.event_registrations WHERE event_id=$1",
    [id],
  );
  return result.rows[0].total as number;
}

export async function updateEventRegistration(eventId: string, registrationId: string, status: "registered" | "attended" | "cancelled", actor: string) {
  const client = await databasePool.connect();
  let committedCancellation = false;
  let updatedRegistration: { id: string; status: string; attendee_name: string } | null = null;
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT id,status,attendee_name FROM app.event_registrations WHERE id=$1 AND event_id=$2 FOR UPDATE", [registrationId, eventId]);
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }
    const current = result.rows[0];
    if (current.status === status) {
      await client.query("COMMIT");
      return current;
    }
    if (current.status !== "registered" || !["attended", "cancelled"].includes(status)) {
      throw new Error("REGISTRATION_TRANSITION_INVALID");
    }
    const updated = await client.query("UPDATE app.event_registrations SET status=$3 WHERE id=$1 AND event_id=$2 RETURNING id,status,attendee_name", [registrationId, eventId, status]);
    await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.registration_updated','church_event',$2,$3::jsonb)", [actor, eventId, JSON.stringify({ registration_id: registrationId, previous_status: current.status, status })]);
    await client.query("COMMIT");
    updatedRegistration = updated.rows[0];
    committedCancellation = status === "cancelled";
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (committedCancellation) {
    try {
      await promoteAfterRegistrationCancellation(eventId, actor);
    } catch (error) {
      console.error("Event waitlist promotion deferred after committed cancellation:", error);
    }
  }
  return updatedRegistration;
}
