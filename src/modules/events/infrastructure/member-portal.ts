import { databasePool } from "@/lib/auth";

export async function getMemberEventOverview(userId: string, requestedUpcomingPage = 1, requestedRegistrationPage = 1) {
  const memberResult = await databasePool.query(
    "SELECT id, first_name, middle_name, last_name, email, phone_number, preferred_locale FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active' LIMIT 1",
    [userId],
  );
  const member = memberResult.rows[0] ?? null;
  if (!member) return {
    member: null, events: [], registrations: [],
    upcomingPagination: { page: 1, totalPages: 1, total: 0 },
    registrationPagination: { page: 1, totalPages: 1, total: 0 },
  };

  const pageSize = 12;
  const [eventCount, registrationCount] = await Promise.all([
    databasePool.query(
      "SELECT count(*)::int AS total FROM app.church_events WHERE status='published' AND starts_at>=now() AND registration_required=true",
    ),
    databasePool.query(
      "SELECT count(*)::int AS total FROM app.event_registrations r JOIN app.church_events e ON e.id=r.event_id WHERE r.member_id=$1",
      [member.id],
    ),
  ]);
  const upcomingTotal = Number(eventCount.rows[0]?.total ?? 0);
  const registrationTotal = Number(registrationCount.rows[0]?.total ?? 0);
  const upcomingTotalPages = Math.max(1, Math.ceil(upcomingTotal / pageSize));
  const registrationTotalPages = Math.max(1, Math.ceil(registrationTotal / pageSize));
  const upcomingPage = Math.min(upcomingTotalPages, Math.max(1, Math.floor(requestedUpcomingPage) || 1));
  const registrationPage = Math.min(registrationTotalPages, Math.max(1, Math.floor(requestedRegistrationPage) || 1));

  const [events, registrations] = await Promise.all([
    databasePool.query(
      `SELECT e.id,e.title,e.description,e.event_type,e.location,e.starts_at,e.ends_at,e.capacity,
        count(r.id) FILTER (WHERE r.status<>'cancelled')::int AS registration_count,
        (SELECT count(*)::int FROM app.event_waitlist w WHERE w.event_id=e.id AND w.status='offered' AND w.offer_expires_at>now()) AS offered_count,
        mine.id AS my_registration_id,mine.status AS my_registration_status,
        mywait.status AS my_waitlist_status,mywait.offer_expires_at AS my_offer_expires_at
       FROM app.church_events e
       LEFT JOIN app.event_registrations r ON r.event_id=e.id
       LEFT JOIN app.event_registrations mine ON mine.event_id=e.id AND mine.member_id=$1 AND mine.status<>'cancelled'
       LEFT JOIN app.event_waitlist mywait ON mywait.event_id=e.id AND mywait.member_id=$1 AND (mywait.status='waiting' OR (mywait.status='offered' AND mywait.offer_expires_at>now()) OR mywait.status='confirmed')
       WHERE e.status='published' AND e.starts_at>=now() AND e.registration_required=true
       GROUP BY e.id,mine.id,mine.status,mywait.status,mywait.offer_expires_at
       ORDER BY e.starts_at ASC,e.created_at ASC,e.id ASC LIMIT $2 OFFSET $3`,
      [member.id, pageSize, (upcomingPage - 1) * pageSize],
    ),
    databasePool.query(
      `SELECT r.id,r.status,r.created_at,e.id AS event_id,e.title,e.event_type,e.location,e.starts_at,e.ends_at
       FROM app.event_registrations r JOIN app.church_events e ON e.id=r.event_id
       WHERE r.member_id=$1 ORDER BY r.created_at DESC,r.id DESC LIMIT $2 OFFSET $3`,
      [member.id, pageSize, (registrationPage - 1) * pageSize],
    ),
  ]);
  return {
    member, events: events.rows, registrations: registrations.rows,
    upcomingPagination: { page: upcomingPage, totalPages: upcomingTotalPages, total: upcomingTotal },
    registrationPagination: { page: registrationPage, totalPages: registrationTotalPages, total: registrationTotal },
  };
}

export async function registerLinkedMemberForEvent(eventId: string, userId: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const memberResult = await client.query(
      "SELECT id,trim(concat_ws(' ',first_name,middle_name,last_name)) AS name,phone_number,email FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active' FOR UPDATE",
      [userId],
    );
    if (!memberResult.rowCount) throw new Error("MEMBER_PROFILE_REQUIRED");
    const member = memberResult.rows[0];
    const eventResult = await client.query(
      "SELECT id,registration_required,capacity,status,starts_at FROM app.church_events WHERE id=$1 FOR UPDATE",
      [eventId],
    );
    const event = eventResult.rows[0];
    if (!event || event.status !== "published" || new Date(event.starts_at) <= new Date()) throw new Error("EVENT_UNAVAILABLE");
    if (!event.registration_required) throw new Error("REGISTRATION_CLOSED");
    const existing = await client.query(
      "SELECT id,status FROM app.event_registrations WHERE event_id=$1 AND member_id=$2 AND status<>'cancelled' LIMIT 1",
      [eventId, member.id],
    );
    if (existing.rowCount) throw new Error("ALREADY_REGISTERED");
    const waitlisted = await client.query("SELECT id FROM app.event_waitlist WHERE event_id=$1 AND member_id=$2 AND (status='waiting' OR (status='offered' AND offer_expires_at>now())) LIMIT 1", [eventId, member.id]);
    if (waitlisted.rowCount) throw new Error("ALREADY_ON_WAITLIST_OR_REGISTERED");
    const count = await client.query(
      `SELECT
        (SELECT count(*) FROM app.event_registrations WHERE event_id=$1 AND status<>'cancelled') +
        (SELECT count(*) FROM app.event_waitlist WHERE event_id=$1 AND status='offered' AND offer_expires_at>now())
        AS total`,
      [eventId],
    );
    if (event.capacity && Number(count.rows[0].total) >= Number(event.capacity)) throw new Error("EVENT_FULL");
    const result = await client.query(
      `INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email,registered_by)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id,event_id,status,created_at`,
      [eventId, member.id, member.name, member.phone_number, member.email, userId],
    );
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.registration_created','church_event',$2,$3::jsonb)",
      [userId, eventId, JSON.stringify({ registration_id: result.rows[0].id, member_id: member.id, source: "member_portal" })],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}
