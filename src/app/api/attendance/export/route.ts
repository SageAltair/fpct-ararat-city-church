import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { csvCell } from "@/lib/csv";

export const runtime = "nodejs";
const SESSION_TYPES = ["sunday_service", "midweek_service", "prayer_meeting", "bible_study", "ministry_meeting", "special_event", "other"] as const;
const SESSION_STATUSES = ["open", "closed", "cancelled"] as const;
const MAX_EXPORT_ROWS = 20_000;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "attendance", ["export"]))) {
    return NextResponse.json({ error: "You cannot export attendance." }, { status: 403 });
  }

  const params = request.nextUrl.searchParams;
  const from = params.get("from")?.trim() ?? "";
  const to = params.get("to")?.trim() ?? "";
  const sessionType = params.get("sessionType")?.trim() ?? "";
  const status = params.get("status")?.trim() ?? "";
  if ((from && !validDate(from)) || (to && !validDate(to))) {
    return NextResponse.json({ error: "Dates must use valid YYYY-MM-DD values." }, { status: 400 });
  }
  if (from && to && from > to) return NextResponse.json({ error: "The start date must be on or before the end date." }, { status: 400 });
  if (sessionType && !SESSION_TYPES.includes(sessionType as typeof SESSION_TYPES[number])) {
    return NextResponse.json({ error: "Invalid attendance session type." }, { status: 400 });
  }
  if (status && !SESSION_STATUSES.includes(status as typeof SESSION_STATUSES[number])) {
    return NextResponse.json({ error: "Invalid attendance session status." }, { status: 400 });
  }

  const canReadVisitors = await hasPermission(session.user.id, "visitors", ["read"]);
  const result = await databasePool.query(
    `SELECT s.session_number, s.title AS session_title, s.session_type,
       to_char(s.session_date, 'YYYY-MM-DD') AS session_date, s.status AS session_status,
       CASE WHEN r.visitor_id IS NOT NULL AND NOT $5::boolean THEN 'Visitor'
            ELSE coalesce(nullif(trim(concat_ws(' ', m.first_name, m.middle_name, m.last_name)), ''),
                          nullif(trim(concat_ws(' ', v.first_name, v.last_name)), ''), r.attendee_name) END AS attendee_name,
       CASE WHEN r.visitor_id IS NOT NULL AND NOT $5::boolean THEN NULL
            ELSE coalesce(m.member_number, v.visitor_number) END AS attendee_reference,
       CASE WHEN r.member_id IS NOT NULL THEN 'member'
            WHEN r.visitor_id IS NOT NULL THEN 'visitor' ELSE 'guest' END AS attendee_type,
       to_char(r.checked_in_at AT TIME ZONE 'Africa/Dar_es_Salaam', 'YYYY-MM-DD HH24:MI:SS') AS checked_in_at_local,
       r.check_in_method
     FROM app.attendance_sessions s
     JOIN app.attendance_records r ON r.session_id = s.id
     LEFT JOIN app.members m ON m.id = r.member_id
     LEFT JOIN app.visitors v ON v.id = r.visitor_id
     WHERE ($1::date IS NULL OR s.session_date >= $1::date)
       AND ($2::date IS NULL OR s.session_date <= $2::date)
       AND ($3::text = '' OR s.session_type = $3)
       AND ($4::text = '' OR s.status = $4)
     ORDER BY s.session_date DESC, s.session_number DESC, r.checked_in_at DESC
     LIMIT $6`,
    [from || null, to || null, sessionType, status, canReadVisitors, MAX_EXPORT_ROWS + 1],
  );
  if (result.rows.length > MAX_EXPORT_ROWS) {
    return NextResponse.json({ error: "This export exceeds 20,000 check-ins. Narrow the date range or session filters and try again." }, { status: 413 });
  }

  const rows = [
    ["Session number", "Session title", "Session type", "Session date", "Session status", "Attendee name", "Attendee reference", "Attendee type", "Checked in at (Africa/Dar_es_Salaam)", "Check-in method"],
    ...result.rows.map((row) => [row.session_number, row.session_title, row.session_type, row.session_date, row.session_status, row.attendee_name, row.attendee_reference, row.attendee_type, row.checked_in_at_local, row.check_in_method]),
  ];
  const body = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  await databasePool.query(
    "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'attendance.global_exported','attendance_records',NULL,$2::jsonb)",
    [session.user.id, JSON.stringify({ records_exported: result.rows.length, format: "csv", filters: { from: from || null, to: to || null, session_type: sessionType || null, status: status || null }, visitor_details_included: canReadVisitors })],
  );
  return new NextResponse(body, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="attendance-global-${new Date().toISOString().slice(0, 10)}.csv"`,
    "Cache-Control": "no-store",
  } });
}
