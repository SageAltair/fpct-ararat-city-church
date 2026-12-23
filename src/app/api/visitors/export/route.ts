import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth, databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { csvCell } from "@/lib/csv";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "visitors", ["read"])) || !(await hasPermission(session.user.id, "visitors", ["export"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const status = request.nextUrl.searchParams.get("status") ?? "all";
  if (!["all", "new", "contacted", "connected", "converted", "archived"].includes(status)) {
    return NextResponse.json({ error: "Invalid visitor status filter." }, { status: 422 });
  }
  try {
    const result = await databasePool.query(`
      SELECT v.visitor_number,v.first_name,v.last_name,v.phone_number,v.email,
        to_char(v.visit_date,'YYYY-MM-DD') AS visit_date,v.first_visit,v.source,v.status,
        v.preferred_locale,v.consent_to_contact,u.name AS assigned_to,
        to_char(v.next_follow_up_at,'YYYY-MM-DD') AS next_follow_up_at,m.member_number AS converted_member_number
      FROM app.visitors v LEFT JOIN public."user" u ON u.id=v.assigned_to
      LEFT JOIN app.members m ON m.id=v.converted_member_id
      WHERE ($1='all' AND v.archived_at IS NULL) OR ($1='archived' AND v.archived_at IS NOT NULL) OR ($1 NOT IN ('all','archived') AND v.archived_at IS NULL AND v.status=$1)
      ORDER BY v.visit_date DESC,v.created_at DESC LIMIT 20001
    `, [status]);
    if (result.rows.length > 20000) return NextResponse.json({ error: "Visitor export exceeds 20,000 rows. Narrow the status filter." }, { status: 413 });
    await databasePool.query(
      "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'visitor.directory_exported','visitor',NULL,$2::jsonb)",
      [session.user.id, JSON.stringify({ records_exported: result.rows.length, status_filter: status, format: "csv" })],
    );
    const keys = Object.keys(result.rows[0] ?? {visitor_number:"",first_name:"",last_name:"",phone_number:"",email:"",visit_date:"",first_visit:"",source:"",status:"",preferred_locale:"",consent_to_contact:"",assigned_to:"",next_follow_up_at:"",converted_member_number:""});
    const csv = [keys, ...result.rows.map(row => keys.map(key => row[key]))].map(row => row.map(csvCell).join(",")).join("\r\n");
    return new NextResponse("\uFEFF" + csv, { headers: { "Content-Type":"text/csv; charset=utf-8", "Content-Disposition":'attachment; filename="fpct-visitors-'+status+'.csv"', "Cache-Control":"no-store" } });
  } catch (error) {
    console.error("Visitor export failed", error);
    return NextResponse.json({ error: "Visitor export is temporarily unavailable." }, { status: 503 });
  }
}
