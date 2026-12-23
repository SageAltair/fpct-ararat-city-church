import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { csvCell } from "@/lib/csv";

export const runtime = "nodejs";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "ministries", ["read"])) || !(await hasPermission(session.user.id, "ministries", ["export"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  try {
    const result = await databasePool.query(`
      SELECT m.ministry_number,m.name,m.description,m.ministry_type,m.status,m.meeting_schedule,
        (SELECT concat_ws(' ',p.first_name,p.middle_name,p.last_name) FROM app.ministry_assignments a
          JOIN app.members p ON p.id=a.member_id WHERE a.ministry_id=m.id AND a.status='active'
          AND a.assignment_role='leader' AND p.deleted_at IS NULL AND p.membership_status='active'
          ORDER BY a.start_date DESC LIMIT 1) AS leader_name,
        (SELECT count(DISTINCT a.member_id)::int FROM app.ministry_assignments a JOIN app.members p ON p.id=a.member_id
          WHERE a.ministry_id=m.id AND a.status='active' AND p.deleted_at IS NULL AND p.membership_status='active') AS active_members,
        (SELECT count(*)::int FROM app.ministry_activities a WHERE a.ministry_id=m.id) AS activity_count,
        to_char(m.created_at AT TIME ZONE 'Africa/Dar_es_Salaam','YYYY-MM-DD HH24:MI') AS created_at
      FROM app.ministries m WHERE m.status<>'archived' ORDER BY m.name LIMIT 20001
    `);
    if (result.rows.length > 20000) return NextResponse.json({ error: "Ministry export exceeds 20,000 rows." }, { status: 413 });
    await databasePool.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.directory_exported','ministry',NULL,$2::jsonb)",
      [session.user.id, JSON.stringify({ records_exported: result.rows.length, format: "csv" })],
    );
    const keys = Object.keys(result.rows[0] ?? {ministry_number:"",name:"",description:"",ministry_type:"",status:"",meeting_schedule:"",leader_name:"",active_members:"",activity_count:"",created_at:""});
    const csv = [keys, ...result.rows.map(row => keys.map(key => row[key]))].map(row => row.map(csvCell).join(",")).join("\r\n");
    return new NextResponse("\uFEFF" + csv, { headers: { "Content-Type":"text/csv; charset=utf-8", "Content-Disposition":'attachment; filename="fpct-ministries.csv"', "Cache-Control":"no-store" } });
  } catch (error) {
    console.error("Ministry export failed", error);
    return NextResponse.json({ error: "Ministry export is temporarily unavailable." }, { status: 503 });
  }
}
