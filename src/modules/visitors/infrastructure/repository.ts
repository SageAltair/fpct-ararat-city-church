import { databasePool } from "@/lib/auth";

export async function listVisitors(query = "", status = "all", followUp = "all") {
  const values: unknown[] = [];
  const filters: string[] = [];
  if (status === "archived") {
    filters.push("archived_at IS NOT NULL AND status = 'archived'");
  } else {
    filters.push("archived_at IS NULL");
    if (status !== "all") { values.push(status); filters.push("status = $" + values.length); }
  }
  if (followUp === "due") filters.push("next_follow_up_at IS NOT NULL AND next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived')");
  if (query.trim()) {
    values.push("%" + query.trim().toLowerCase() + "%");
    const p = "$" + values.length;
    filters.push("(lower(first_name) LIKE " + p + " OR lower(last_name) LIKE " + p + " OR lower(coalesce(email,'')) LIKE " + p + " OR phone_number LIKE " + p + " OR lower(visitor_number) LIKE " + p + ")");
  }
  const result = await databasePool.query(
    "SELECT id, visitor_number, first_name, last_name, phone_number, email, to_char(visit_date,'YYYY-MM-DD') AS visit_date, first_visit, source, status, preferred_locale, consent_to_contact, assigned_to, to_char(next_follow_up_at,'YYYY-MM-DD') AS next_follow_up_at, converted_member_id, created_at FROM app.visitors WHERE " + filters.join(" AND ") + " ORDER BY CASE WHEN next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived') THEN 0 ELSE 1 END, next_follow_up_at ASC NULLS LAST, visit_date DESC, created_at DESC, id ASC LIMIT 250",
    values,
  );
  return result.rows;
}

export async function getVisitor(id: string) {
  const result = await databasePool.query(
    "SELECT v.id, v.visitor_number, v.first_name, v.last_name, v.phone_number, v.email, to_char(v.visit_date,'YYYY-MM-DD') AS visit_date, v.first_visit, v.source, v.status, v.preferred_locale, v.consent_to_contact, v.contact_consent_at, v.contact_consent_by, cu.name AS contact_consent_by_name, v.assigned_to, to_char(v.next_follow_up_at,'YYYY-MM-DD') AS next_follow_up_at, v.converted_member_id, v.notes, v.created_at, v.updated_at, u.name AS assigned_name FROM app.visitors v LEFT JOIN public.\"user\" u ON u.id=v.assigned_to LEFT JOIN public.\"user\" cu ON cu.id=v.contact_consent_by WHERE v.id=$1 AND v.archived_at IS NULL",
    [id],
  );
  if (!result.rows[0]) return null;
  const followUps = await databasePool.query(
    "SELECT f.id, f.contacted_at, f.channel, f.outcome, f.summary, to_char(f.next_follow_up_at,'YYYY-MM-DD') AS next_follow_up_at, u.name AS created_by_name FROM app.visitor_follow_ups f LEFT JOIN public.\"user\" u ON u.id=f.created_by WHERE f.visitor_id=$1 ORDER BY f.contacted_at DESC LIMIT 100",
    [id],
  );
  return { ...result.rows[0], follow_ups: followUps.rows };
}

export async function createVisitor(data: {
  firstName: string; lastName: string; phoneNumber?: string; email?: string; visitDate?: string;
  firstVisit: boolean; source: string; preferredLocale: string; consentToContact: boolean; notes?: string;
}, actorId: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "INSERT INTO app.visitors (first_name,last_name,phone_number,email,visit_date,first_visit,source,preferred_locale,consent_to_contact,contact_consent_at,contact_consent_by,notes,created_by,updated_by) VALUES ($1,$2,$3,$4,COALESCE($5::date,CURRENT_DATE),$6,$7,$8,$9,CASE WHEN $9 THEN now() ELSE NULL END,CASE WHEN $9 THEN $11 ELSE NULL END,$10,$11,$11) RETURNING id,visitor_number,first_name,last_name,status",
      [data.firstName,data.lastName,data.phoneNumber ?? null,data.email ?? null,data.visitDate ?? null,data.firstVisit,data.source,data.preferredLocale,data.consentToContact,data.notes ?? null,actorId],
    );
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id,action,resource,resource_id,metadata) VALUES ($1,'visitor.created','visitor',$2,$3::jsonb)",
      [actorId,result.rows[0].id,JSON.stringify({ visitor_number: result.rows[0].visitor_number })],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function updateVisitor(id: string, data: Record<string, unknown>, actorId: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "UPDATE app.visitors SET first_name=COALESCE($2,first_name), last_name=COALESCE($3,last_name), phone_number=COALESCE($4,phone_number), email=COALESCE($5,email), source=COALESCE($6,source), status=COALESCE($7,status), preferred_locale=COALESCE($8,preferred_locale), consent_to_contact=COALESCE($9,consent_to_contact), contact_consent_at=CASE WHEN $9::boolean IS TRUE THEN now() WHEN $9::boolean IS FALSE THEN NULL ELSE contact_consent_at END, contact_consent_by=CASE WHEN $9::boolean IS TRUE THEN $15 WHEN $9::boolean IS FALSE THEN NULL ELSE contact_consent_by END, assigned_to=CASE WHEN $10::boolean THEN $11 ELSE assigned_to END, next_follow_up_at=CASE WHEN $12::boolean THEN $13::date ELSE next_follow_up_at END, notes=COALESCE($14,notes), updated_by=$15 WHERE id=$1 AND archived_at IS NULL RETURNING id,visitor_number,status",
      [id,data.firstName ?? null,data.lastName ?? null,data.phoneNumber ?? null,data.email ?? null,data.source ?? null,data.status ?? null,data.preferredLocale ?? null,data.consentToContact ?? null,data.assignProvided ?? false,data.assignedTo ?? null,data.nextDateProvided ?? false,data.nextFollowUpAt ?? null,data.notes ?? null,actorId],
    );
    if (!result.rows[0]) { await client.query("ROLLBACK"); return null; }
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id,action,resource,resource_id,metadata) VALUES ($1,'visitor.updated','visitor',$2,$3::jsonb)",
      [actorId,id,JSON.stringify({ fields: Object.keys(data).filter((key) => !["assignProvided","nextDateProvided"].includes(key)), contact_consent: data.consentToContact ?? null })],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function addVisitorFollowUp(id: string, data: { channel: string; outcome: string; summary: string; nextFollowUpAt: string | null }, actorId: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const visitor = await client.query("SELECT id,status,consent_to_contact FROM app.visitors WHERE id=$1 AND archived_at IS NULL FOR UPDATE", [id]);
    if (!visitor.rows[0]) { await client.query("ROLLBACK"); return null; }
    if (["converted", "archived"].includes(visitor.rows[0].status)) {
      await client.query("ROLLBACK");
      throw new Error("VISITOR_CLOSED");
    }
    if (!visitor.rows[0].consent_to_contact && data.channel !== "in_person") {
      await client.query("ROLLBACK");
      throw new Error("CONTACT_CONSENT_REQUIRED");
    }
    await client.query(
      "INSERT INTO app.visitor_follow_ups (visitor_id,channel,outcome,summary,next_follow_up_at,created_by) VALUES ($1,$2,$3,$4,$5,$6)",
      [id,data.channel,data.outcome,data.summary,data.nextFollowUpAt,actorId],
    );
    const status = visitor.rows[0].status === "new" ? "contacted" : visitor.rows[0].status;
    await client.query("UPDATE app.visitors SET status=$2,next_follow_up_at=$3,updated_by=$4 WHERE id=$1", [id,status,data.nextFollowUpAt,actorId]);
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id,action,resource,resource_id,metadata) VALUES ($1,'visitor.follow_up_added','visitor',$2,$3::jsonb)",
      [actorId,id,JSON.stringify({ channel: data.channel, outcome: data.outcome, next_follow_up_at: data.nextFollowUpAt })],
    );
    await client.query("COMMIT");
    return { success: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function archiveVisitor(id: string, actorId: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("UPDATE app.visitors SET status='archived',archived_at=now(),updated_by=$2 WHERE id=$1 AND archived_at IS NULL RETURNING id", [id,actorId]);
    if (!result.rows[0]) { await client.query("ROLLBACK"); return false; }
    await client.query(
      "INSERT INTO app.audit_log (actor_user_id,action,resource,resource_id,metadata) VALUES ($1,'visitor.archived','visitor',$2,'{}'::jsonb)",
      [actorId,id],
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}


export async function getVisitorDashboardReport() {
  const [summary, recent] = await Promise.all([
    databasePool.query(`SELECT
      count(*)::int AS total,
      count(*) FILTER (WHERE visit_date >= date_trunc('month', CURRENT_DATE))::int AS this_month,
      count(*) FILTER (WHERE status = 'new')::int AS new_visitors,
      count(*) FILTER (WHERE status = 'converted')::int AS converted,
      count(*) FILTER (WHERE next_follow_up_at IS NOT NULL AND next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived'))::int AS follow_ups_due
      FROM app.visitors WHERE archived_at IS NULL`),
    databasePool.query(`SELECT id, visitor_number, first_name, last_name,
      to_char(visit_date,'YYYY-MM-DD') AS visit_date, status, consent_to_contact,
      to_char(next_follow_up_at,'YYYY-MM-DD') AS next_follow_up_at
      FROM app.visitors WHERE archived_at IS NULL
      ORDER BY visit_date DESC, created_at DESC, id ASC LIMIT 5`),
  ]);
  return { summary: summary.rows[0], recent: recent.rows };
}


export async function listVisitorsPage(
  query = "",
  status = "all",
  followUp = "all",
  requestedPage = 1,
  requestedPageSize = 25,
) {
  const values: unknown[] = [];
  const filters: string[] = [];
  if (status === "archived") {
    filters.push("archived_at IS NOT NULL AND status = 'archived'");
  } else {
    filters.push("archived_at IS NULL");
    if (status !== "all") {
      values.push(status);
      filters.push("status = $" + values.length);
    }
  }
  if (followUp === "due") {
    filters.push("next_follow_up_at IS NOT NULL AND next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived')");
  }
  if (query.trim()) {
    values.push("%" + query.trim().toLowerCase() + "%");
    const parameter = "$" + values.length;
    filters.push("(lower(first_name) LIKE " + parameter + " OR lower(last_name) LIKE " + parameter + " OR lower(coalesce(email,'')) LIKE " + parameter + " OR phone_number LIKE " + parameter + " OR lower(visitor_number) LIKE " + parameter + ")");
  }

  const where = filters.join(" AND ");
  const counts = await databasePool.query(
    "SELECT count(*)::int AS total, (SELECT count(*)::int FROM app.visitors WHERE archived_at IS NULL AND next_follow_up_at IS NOT NULL AND next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived')) AS due_total FROM app.visitors WHERE " + where,
    values,
  );
  const total = Number(counts.rows[0]?.total ?? 0);
  const pageSize = Math.max(1, Math.min(100, Math.floor(requestedPageSize) || 25));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const pageValues = [...values, pageSize, (page - 1) * pageSize];
  const limitParameter = pageValues.length - 1;
  const offsetParameter = pageValues.length;

  const result = await databasePool.query(
    "SELECT id, visitor_number, first_name, last_name, phone_number, email, to_char(visit_date,'YYYY-MM-DD') AS visit_date, first_visit, source, status, preferred_locale, consent_to_contact, assigned_to, to_char(next_follow_up_at,'YYYY-MM-DD') AS next_follow_up_at, converted_member_id, created_at FROM app.visitors WHERE " + where + " ORDER BY CASE WHEN next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived') THEN 0 ELSE 1 END, next_follow_up_at ASC NULLS LAST, visit_date DESC, created_at DESC, id ASC LIMIT $" + limitParameter + " OFFSET $" + offsetParameter,
    pageValues,
  );

  return {
    visitors: result.rows,
    total,
    dueTotal: Number(counts.rows[0]?.due_total ?? 0),
    page,
    pageSize,
    totalPages,
  };
}
