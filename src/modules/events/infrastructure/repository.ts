import { databasePool } from "@/lib/auth";
import { recordContentAudit } from "@/modules/content/infrastructure/audit";

export async function listEvents(publicOnly = false) {
  const result = await databasePool.query(
    `SELECT e.*, (e.status IN ('draft','published') AND e.starts_at >= now()) AS is_upcoming,
      count(r.id) FILTER (WHERE r.status <> 'cancelled')::int AS registration_count
     FROM app.church_events e
     LEFT JOIN app.event_registrations r ON r.event_id = e.id
     WHERE ($1::boolean = false OR e.status IN ('published','completed'))
     GROUP BY e.id ORDER BY e.starts_at DESC LIMIT 300`,
    [publicOnly],
  );
  return result.rows;
}

async function notifyEventMembers(client: import("pg").PoolClient, event: {id:string;title:string;starts_at:string;location:string|null}, actor: string) {
  const result = await client.query(
    `INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by)
     SELECT m.auth_user_id,$1,
       concat('Starts: ',to_char($2::timestamptz AT TIME ZONE 'Africa/Dar_es_Salaam','DD Mon YYYY, HH24:MI'),
         CASE WHEN $3::text IS NULL OR btrim($3::text)='' THEN '' ELSE ' · '||$3::text END),
       'event','/member/events',$4
     FROM app.members m
     LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id
     WHERE m.auth_user_id IS NOT NULL AND m.deleted_at IS NULL AND m.membership_status='active'
       AND $2::timestamptz>=now() AND coalesce(pref.events_enabled,true)`,
    [event.title,event.starts_at,event.location,actor],
  );
  return result.rowCount ?? 0;
}

export async function createEvent(values: Record<string, unknown>, actor: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO app.church_events
        (title,description,event_type,location,starts_at,ends_at,registration_required,capacity,status,created_by,updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING *`,
      [values.title, values.description || null, values.eventType, values.location || null, values.startsAt, values.endsAt || null, values.registrationRequired === true, values.capacity || null, values.status, actor],
    );
    const event = result.rows[0];
    const recipientCount = event.status === "published" ? await notifyEventMembers(client,event,actor) : 0;
    await recordContentAudit(actor, "event.created", event.id, { title: values.title, notification_recipient_count: recipientCount }, client);
    await client.query("COMMIT");
    return event;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function updateEvent(id: string, values: Record<string, unknown>, actor: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const previous = await client.query("SELECT status FROM app.church_events WHERE id=$1 FOR UPDATE",[id]);
    if (!previous.rowCount) { await client.query("ROLLBACK"); return null; }
    const requestedCapacity = values.capacity === undefined || values.capacity === null || values.capacity === "" ? null : Number(values.capacity);
    if (requestedCapacity !== null) {
      const registrations = await client.query(
        "SELECT count(*)::int AS total FROM app.event_registrations WHERE event_id=$1 AND status<>'cancelled'",
        [id],
      );
      if (requestedCapacity < registrations.rows[0].total) throw new Error("EVENT_CAPACITY_BELOW_REGISTERED");
    }
    const result = await client.query(
      `UPDATE app.church_events SET title=$2,description=$3,event_type=$4,location=$5,
        starts_at=$6,ends_at=$7,registration_required=$8,capacity=$9,status=$10,updated_by=$11
       WHERE id=$1 RETURNING *`,
      [id, values.title, values.description || null, values.eventType, values.location || null, values.startsAt, values.endsAt || null, values.registrationRequired === true, values.capacity || null, values.status, actor],
    );
    const event = result.rows[0];
    const newlyPublished = previous.rows[0].status !== "published" && event.status === "published";
    const recipientCount = newlyPublished ? await notifyEventMembers(client,event,actor) : 0;
    await recordContentAudit(actor, "event.updated", id, { status: values.status, notification_recipient_count: recipientCount }, client);
    await client.query("COMMIT");
    return event;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}
export async function getEvent(id: string) {
  const result = await databasePool.query("SELECT * FROM app.church_events WHERE id=$1", [id]);
  return result.rows[0] ?? null;
}

export async function registerForEvent(id: string, values: Record<string, unknown>, actor: string | null) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const event = await client.query(
      "SELECT id,registration_required,capacity,status,starts_at FROM app.church_events WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!event.rowCount || event.rows[0].status !== "published" || new Date(event.rows[0].starts_at) < new Date()) {
      throw new Error("EVENT_UNAVAILABLE");
    }
    if (!event.rows[0].registration_required) throw new Error("REGISTRATION_CLOSED");

    // The event row lock serializes this duplicate check with all registrations
    // for the same event, preventing concurrent double submissions.
    const duplicate = await client.query(
      `SELECT id FROM app.event_registrations
       WHERE event_id=$1 AND status<>'cancelled'
         AND (
           ($5::uuid IS NOT NULL AND member_id=$5::uuid)
           OR (
             lower(trim(attendee_name))=lower(trim($2))
             AND (
               ($3::text<>'' AND regexp_replace($3,'[^0-9]','','g')<>'' AND regexp_replace(coalesce(phone_number,''),'[^0-9]','','g')=regexp_replace($3,'[^0-9]','','g'))
               OR ($4::text<>'' AND lower(trim(coalesce(email,'')))=lower(trim($4)))
               OR ($3::text='' AND $4::text='')
             )
           )
         )
       LIMIT 1`,
      [id, values.name, values.phone || "", values.email || "", values.memberId || null],
    );
    if (duplicate.rowCount) throw new Error("EVENT_ALREADY_REGISTERED");

    const count = await client.query(
      "SELECT count(*)::int AS total FROM app.event_registrations WHERE event_id=$1 AND status<>'cancelled'",
      [id],
    );
    if (event.rows[0].capacity && count.rows[0].total >= event.rows[0].capacity) throw new Error("EVENT_FULL");

    const result = await client.query(
      `INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email,registered_by)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id,event_id,attendee_name,status,created_at`,
      [id, values.memberId || null, values.name, values.phone || null, values.email || null, actor],
    );
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.registration_created','church_event',$2,$3::jsonb)",
      [actor, id, JSON.stringify({ registration_id: result.rows[0].id })],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
