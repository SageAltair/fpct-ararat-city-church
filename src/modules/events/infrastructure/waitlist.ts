import { createHash, createHmac } from "node:crypto";
import { databasePool } from "@/lib/auth";
import { sendChurchEmail, escapeEmailHtml, emailDeliveryConfigured } from "@/lib/email/resend";

type Offer = { id: string; event_id: string; attendee_name: string; email: string | null; member_id: string | null; title: string; starts_at: string; language: "en" | "sw"; offer_token: string };

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function createOfferToken(waitlistId: string, offeredAt: string | Date) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("WAITLIST_TOKEN_SECRET_UNAVAILABLE");
  const timestamp = new Date(offeredAt).toISOString();
  return createHmac("sha256", secret)
    .update(`event-waitlist:${waitlistId}:${timestamp}`)
    .digest("base64url");
}

async function promoteNext(client: import("pg").PoolClient, eventId: string, actor: string | null): Promise<Offer | null> {
  const eventResult = await client.query(
    "SELECT id,title,starts_at,capacity,status FROM app.church_events WHERE id=$1 FOR UPDATE",
    [eventId],
  );
  const event = eventResult.rows[0];
  if (!event || event.status !== "published" || new Date(event.starts_at) <= new Date()) return null;
  await client.query(
    "UPDATE app.event_waitlist SET status='expired' WHERE event_id=$1 AND status='offered' AND offer_expires_at<=now()",
    [eventId],
  );
  if (event.capacity == null) return null;
  const occupied = await client.query(
    `SELECT
       (SELECT count(*) FROM app.event_registrations WHERE event_id=$1 AND status<>'cancelled') +
       (SELECT count(*) FROM app.event_waitlist WHERE event_id=$1 AND status='offered' AND offer_expires_at>now())
       AS total`,
    [eventId],
  );
  if (Number(occupied.rows[0].total) >= Number(event.capacity)) return null;
  const next = await client.query(
    `SELECT w.id,w.member_id,w.attendee_name,w.email,coalesce(m.preferred_locale,'sw') AS language
     FROM app.event_waitlist w LEFT JOIN app.members m ON m.id=w.member_id
     WHERE w.event_id=$1 AND w.status='waiting'
     ORDER BY w.queue_position ASC LIMIT 1
     FOR UPDATE OF w SKIP LOCKED`,
    [eventId],
  );
  if (!next.rowCount) return null;
  const offered = await client.query(
    `UPDATE app.event_waitlist SET status='offered',offered_at=now(),
       offer_expires_at=now()+interval '24 hours',
       email_delivery_status=CASE WHEN email IS NULL OR btrim(email)='' THEN 'not_applicable' ELSE 'pending' END
     WHERE id=$1 RETURNING id,event_id,attendee_name,email,member_id,offered_at`,
    [next.rows[0].id],
  );
  const row = offered.rows[0];
  const token = createOfferToken(row.id, row.offered_at);
  await client.query("UPDATE app.event_waitlist SET offer_token_hash=$2 WHERE id=$1", [row.id, tokenHash(token)]);
  if (row.member_id) {
    await client.query(
      `INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,created_by)
       SELECT m.auth_user_id,
         CASE WHEN m.preferred_locale='sw' THEN 'Nafasi imepatikana: '||$2 ELSE 'A place is available: '||$2 END,
         CASE WHEN m.preferred_locale='sw' THEN 'Una saa 24 kuthibitisha nafasi yako kwenye '||$2||'. Fungua Matukio Yangu kuthibitisha.'
              ELSE 'You have 24 hours to confirm your place in '||$2||'. Open My Events to confirm.' END,
         'event','/member/events',$3
       FROM app.members m
       LEFT JOIN app.member_notification_preferences pref ON pref.user_id=m.auth_user_id
       WHERE m.id=$1 AND m.auth_user_id IS NOT NULL AND coalesce(pref.events_enabled,true)`,
      [row.member_id, event.title, actor],
    );
  }
  return { ...row, language: next.rows[0].language === "en" ? "en" : "sw", title: event.title, starts_at: event.starts_at, offer_token: token };
}

async function deliverOffer(offer: Offer): Promise<"sent" | "failed" | "skipped"> {
  if (!offer.email) return "skipped";
  if (!emailDeliveryConfigured()) {
    await databasePool.query(
      "UPDATE app.event_waitlist SET email_delivery_status='failed',email_delivery_attempts=email_delivery_attempts+1,email_delivery_error='Email provider is not configured.' WHERE id=$1",
      [offer.id],
    );
    return "failed";
  }
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL || process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredOrigin) {
    await databasePool.query("UPDATE app.event_waitlist SET email_delivery_status='failed',email_delivery_attempts=email_delivery_attempts+1,email_delivery_error='Public site URL is not configured.' WHERE id=$1", [offer.id]);
    return "failed";
  }
  const origin = configuredOrigin.replace(/\/$/, "");
  const link = origin + "/events/waitlist/confirm?event=" + encodeURIComponent(offer.event_id) + "&token=" + encodeURIComponent(offer.offer_token);
  const sw = offer.language === "sw";
  const date = new Date(offer.starts_at).toLocaleString(sw ? "sw-TZ" : "en-GB", { timeZone: "Africa/Dar_es_Salaam" });
  const heading = sw ? "Nafasi imepatikana" : "A place is available";
  const greeting = sw ? "Habari " : "Hello ";
  const invitation = sw ? "Nafasi imepatikana kwenye" : "A place has become available for";
  const deadline = sw ? "Una saa 24 kuthibitisha nafasi hii. Usipothibitisha kabla ya muda kuisha, nafasi itatolewa kwa mtu anayefuata." : "You have 24 hours to confirm this place. If you do not confirm before the deadline, it will be offered to the next person.";
  const button = sw ? "Thibitisha nafasi yangu" : "Confirm my place";
  const ignore = sw ? "Ikiwa hukuomba nafasi hii, unaweza kupuuza ujumbe huu." : "If you did not request this place, you can ignore this message.";
  try {
    await databasePool.query("UPDATE app.event_waitlist SET email_delivery_attempts=email_delivery_attempts+1,email_delivery_status='pending' WHERE id=$1", [offer.id]);
    await sendChurchEmail({
      to: offer.email,
      subject: (sw ? "Nafasi imepatikana: " : "A place is available: ") + offer.title,
      idempotencyKey: "event-waitlist-offer:" + offer.id + ":" + tokenHash(offer.offer_token),
      html: "<main lang=\"" + offer.language + "\" style=\"font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#263b30;line-height:1.7\"><p>FPCT ARARAT CITY CHURCH Â· SINGIDA</p><h1>" + heading + "</h1><p>" + greeting + escapeEmailHtml(offer.attendee_name) + ",</p><p>" + invitation + " <strong>" + escapeEmailHtml(offer.title) + "</strong> (" + escapeEmailHtml(date) + ").</p><p>" + deadline + "</p><p><a href=\"" + link + "\" style=\"display:inline-block;padding:12px 20px;background:#173d30;color:white;text-decoration:none\">" + button + "</a></p><p>" + ignore + "</p></main>",
      text: heading + " " + offer.title + ". " + deadline + " " + button + ": " + link,
    });
    await databasePool.query("UPDATE app.event_waitlist SET email_delivery_status='sent',email_delivery_error=NULL WHERE id=$1", [offer.id]);
    return "sent";
  } catch (error) {
    await databasePool.query(
      "UPDATE app.event_waitlist SET email_delivery_status='failed',email_delivery_error=$2 WHERE id=$1",
      [offer.id, error instanceof Error ? error.message.slice(0, 400) : "Email delivery failed."],
    );
    return "failed";
  }
}

export async function joinEventWaitlist(
  eventId: string,
  input: { name: string; phone?: string | null; email?: string | null; memberId?: string | null },
  actor: string | null,
) {
  const client = await databasePool.connect();
  let clientReleased = false;
  try {
    await client.query("BEGIN");
    const eventResult = await client.query(
      "SELECT id,capacity,registration_required,status,starts_at FROM app.church_events WHERE id=$1 FOR UPDATE",
      [eventId],
    );
    const event = eventResult.rows[0];
    if (!event || event.status !== "published" || new Date(event.starts_at) <= new Date()) throw new Error("EVENT_UNAVAILABLE");
    if (!event.registration_required) throw new Error("REGISTRATION_CLOSED");
    if (event.capacity == null) throw new Error("WAITLIST_NOT_AVAILABLE");
    if (!input.memberId && !input.email?.trim()) throw new Error("WAITLIST_EMAIL_REQUIRED");
    await client.query("UPDATE app.event_waitlist SET status='expired' WHERE event_id=$1 AND status='offered' AND offer_expires_at<=now()", [eventId]);
    const occupied = await client.query(
      `SELECT
        (SELECT count(*) FROM app.event_registrations WHERE event_id=$1 AND status<>'cancelled') +
        (SELECT count(*) FROM app.event_waitlist WHERE event_id=$1 AND status='offered' AND offer_expires_at>now()) AS total`,
      [eventId],
    );
    if (Number(occupied.rows[0].total) < Number(event.capacity)) throw new Error("EVENT_HAS_SPACE");
    const duplicate = await client.query(
      `SELECT 1 FROM app.event_registrations WHERE event_id=$1 AND status<>'cancelled' AND
       (($2::uuid IS NOT NULL AND member_id=$2::uuid) OR
        ($3::text<>'' AND lower(trim(coalesce(email,'')))=lower(trim($3))) OR
        ($4::text<>'' AND regexp_replace(coalesce(phone_number,''),'[^0-9]','','g')=regexp_replace($4,'[^0-9]','','g')))
       UNION ALL
       SELECT 1 FROM app.event_waitlist WHERE event_id=$1 AND status IN ('waiting','offered') AND
       (($2::uuid IS NOT NULL AND member_id=$2::uuid) OR
        ($3::text<>'' AND lower(trim(coalesce(email,'')))=lower(trim($3))) OR
        ($4::text<>'' AND regexp_replace(coalesce(phone_number,''),'[^0-9]','','g')=regexp_replace($4,'[^0-9]','','g')))
       LIMIT 1`,
      [eventId, input.memberId ?? null, input.email ?? "", input.phone ?? ""],
    );
    if (duplicate.rowCount) throw new Error("ALREADY_ON_WAITLIST_OR_REGISTERED");
    const inserted = await client.query(
      `INSERT INTO app.event_waitlist(event_id,member_id,attendee_name,phone_number,email,created_by)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id,queue_position,status,created_at`,
      [eventId, input.memberId ?? null, input.name.trim(), input.phone || null, input.email || null, actor],
    );
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.waitlist_joined','church_event',$2,$3::jsonb)",
      [actor, eventId, JSON.stringify({ waitlist_id: inserted.rows[0].id, member_id: input.memberId ?? null })],
    );
    const offer = await promoteNext(client, eventId, actor);
    await client.query("COMMIT");
    client.release();
    clientReleased = true;
    if (offer) {
      try {
        await deliverOffer(offer);
      } catch (error) {
        console.error("Waitlist offer delivery deferred after committed join:", error);
      }
    }
    return inserted.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    if (!clientReleased) client.release();
  }
}

export async function confirmEventWaitlistOffer(eventId: string, token: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const event = await client.query("SELECT id,title,starts_at,status FROM app.church_events WHERE id=$1 FOR UPDATE", [eventId]);
    if (!event.rowCount || event.rows[0].status !== "published" || new Date(event.rows[0].starts_at) <= new Date()) throw new Error("EVENT_UNAVAILABLE");
    await client.query("UPDATE app.event_waitlist SET status='expired' WHERE event_id=$1 AND status='offered' AND offer_expires_at<=now()", [eventId]);
    const offer = await client.query(
      "SELECT id,member_id,attendee_name,phone_number,email FROM app.event_waitlist WHERE event_id=$1 AND status='offered' AND offer_token_hash=$2 AND offer_expires_at>now() FOR UPDATE",
      [eventId, tokenHash(token)],
    );
    if (!offer.rowCount) throw new Error("OFFER_INVALID_OR_EXPIRED");
    const row = offer.rows[0];
    const registration = await client.query(
      `INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email)
       VALUES($1,$2,$3,$4,$5) RETURNING id,event_id,attendee_name,status,created_at`,
      [eventId, row.member_id, row.attendee_name, row.phone_number, row.email],
    );
    await client.query("UPDATE app.event_waitlist SET status='confirmed' WHERE id=$1", [row.id]);
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES(NULL,'event.waitlist_confirmed','church_event',$1,$2::jsonb)",
      [eventId, JSON.stringify({ waitlist_id: row.id, registration_id: registration.rows[0].id })],
    );
    await client.query("COMMIT");
    return registration.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function confirmMemberWaitlistOffer(eventId: string, userId: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const member = await client.query("SELECT id FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL AND membership_status='active'", [userId]);
    if (!member.rowCount) throw new Error("MEMBER_PROFILE_REQUIRED");
    const event = await client.query("SELECT id,starts_at,status FROM app.church_events WHERE id=$1 FOR UPDATE", [eventId]);
    if (!event.rowCount || event.rows[0].status !== "published" || new Date(event.rows[0].starts_at) <= new Date()) throw new Error("EVENT_UNAVAILABLE");
    await client.query("UPDATE app.event_waitlist SET status='expired' WHERE event_id=$1 AND status='offered' AND offer_expires_at<=now()", [eventId]);
    const offer = await client.query(
      "SELECT id,attendee_name,phone_number,email FROM app.event_waitlist WHERE event_id=$1 AND member_id=$2 AND status='offered' AND offer_expires_at>now() FOR UPDATE",
      [eventId, member.rows[0].id],
    );
    if (!offer.rowCount) throw new Error("OFFER_INVALID_OR_EXPIRED");
    const row = offer.rows[0];
    const registration = await client.query(
      "INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email,registered_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,event_id,attendee_name,status,created_at",
      [eventId, member.rows[0].id, row.attendee_name, row.phone_number, row.email, userId],
    );
    await client.query("UPDATE app.event_waitlist SET status='confirmed' WHERE id=$1", [row.id]);
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.waitlist_confirmed','church_event',$2,$3::jsonb)",
      [userId, eventId, JSON.stringify({ waitlist_id: row.id, registration_id: registration.rows[0].id })],
    );
    await client.query("COMMIT");
    return registration.rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function listEventWaitlist(eventId: string, offset = 0, limit = 100) {
  const result = await databasePool.query(
    `SELECT id,attendee_name,phone_number,email,status,queue_position,created_at,offered_at,offer_expires_at,email_delivery_status
     FROM app.event_waitlist WHERE event_id=$1 ORDER BY queue_position ASC LIMIT $2 OFFSET $3`,
    [eventId, Math.min(Math.max(limit,1),100), Math.max(offset,0)],
  );
  return result.rows;
}

export async function countEventWaitlist(eventId: string) {
  const result = await databasePool.query("SELECT count(*)::int AS total FROM app.event_waitlist WHERE event_id=$1", [eventId]);
  return result.rows[0].total as number;
}

export async function cancelWaitlistEntry(eventId: string, waitlistId: string, actor: string) {
  const client = await databasePool.connect();
  let clientReleased = false;
  let offer: Offer | null = null;
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM app.church_events WHERE id=$1 FOR UPDATE", [eventId]);
    const result = await client.query("UPDATE app.event_waitlist SET status='cancelled' WHERE id=$1 AND event_id=$2 AND status IN ('waiting','offered') RETURNING id", [waitlistId,eventId]);
    if (!result.rowCount) throw new Error("WAITLIST_ENTRY_NOT_FOUND");
    await client.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'event.waitlist_cancelled','church_event',$2,$3::jsonb)",
      [actor,eventId,JSON.stringify({waitlist_id:waitlistId})],
    );
    offer = await promoteNext(client,eventId,actor);
    await client.query("COMMIT");
    client.release();
    clientReleased = true;
    if (offer) {
      try {
        await deliverOffer(offer);
      } catch (error) {
        console.error("Waitlist offer delivery deferred after committed cancellation:", error);
      }
    }
    return true;
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>undefined);
    throw error;
  } finally {
    if (!clientReleased) client.release();
  }
}

export async function promoteAvailableEventWaitlist(eventId: string, actor: string) {
  const client = await databasePool.connect();
  const offers: Offer[] = [];
  try {
    await client.query("BEGIN");
    for (let i = 0; i < 100; i += 1) {
      const offer = await promoteNext(client,eventId,actor);
      if (!offer) break;
      offers.push(offer);
    }
    await client.query("COMMIT");
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>undefined);
    throw error;
  } finally { client.release(); }
  for (const offer of offers) await deliverOffer(offer);
}

export async function promoteAfterRegistrationCancellation(eventId: string, actor: string) {
  return promoteAvailableEventWaitlist(eventId, actor);
}
export async function processEventWaitlistPromotions() {
  const events = await databasePool.query(
    `SELECT DISTINCT e.id FROM app.church_events e JOIN app.event_waitlist w ON w.event_id=e.id
     WHERE e.status='published' AND e.starts_at>now() AND e.capacity IS NOT NULL
       AND (w.status='waiting' OR (w.status='offered' AND
         (w.offer_expires_at<=now() OR (w.email_delivery_status IN ('pending','failed') AND w.email_delivery_attempts<3))))
     ORDER BY e.id`,
  );
  let offersAttempted = 0, offersSent = 0, offersFailed = 0;
  for (const item of events.rows) {
    const client = await databasePool.connect();
    const offers: Offer[] = [];
    try {
      await client.query("BEGIN");
      for (let i=0;i<100;i+=1) {
        const offer = await promoteNext(client,item.id,null);
        if (!offer) break;
        offers.push(offer);
      }
      const retry = await client.query(
        `SELECT w.id,w.event_id,w.attendee_name,w.email,w.member_id,w.offered_at,e.title,e.starts_at,coalesce(m.preferred_locale,'sw') AS language
         FROM app.event_waitlist w JOIN app.church_events e ON e.id=w.event_id LEFT JOIN app.members m ON m.id=w.member_id
         WHERE w.event_id=$1 AND w.status='offered' AND w.offer_expires_at>now()
           AND w.email IS NOT NULL AND w.email_delivery_status IN ('pending','failed')
           AND w.email_delivery_attempts<3 AND NOT (w.id=ANY($2::uuid[]))
         FOR UPDATE OF w`,
        [item.id,offers.map((offer)=>offer.id)],
      );
      for (const row of retry.rows) {
        const token = createOfferToken(row.id, row.offered_at);
        await client.query("UPDATE app.event_waitlist SET offer_token_hash=$2,email_delivery_status='pending' WHERE id=$1",[row.id,tokenHash(token)]);
        offers.push({...row,language:row.language==="en"?"en":"sw",offer_token:token});
      }
      await client.query("COMMIT");
    } catch(error) { await client.query("ROLLBACK").catch(()=>undefined); throw error; }
    finally { client.release(); }
    for (const offer of offers) {
      try {
        const outcome = await deliverOffer(offer);
        if (outcome === "sent") offersSent += 1;
        else if (outcome === "failed") offersFailed += 1;
        if (outcome !== "skipped") offersAttempted += 1;
      } catch (error) {
        console.error("Waitlist email retry deferred for entry " + offer.id + ":", error);
      }
    }
  }
  return { eventsChecked: events.rowCount ?? 0, offersAttempted, offersSent, offersFailed };
}
