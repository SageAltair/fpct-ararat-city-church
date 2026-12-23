import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { getEngagementAnalytics } from "@/modules/website/infrastructure/engagement-analytics";
import { csvCell as cell } from "@/lib/csv";
import { databasePool } from "@/lib/auth";

export const runtime = "nodejs";


export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "reports", ["read"])) || !(await hasPermission(session.user.id, "reports", ["export"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const days = Number(request.nextUrl.searchParams.get("days") ?? "30");
  if (![7, 30, 90].includes(days)) return NextResponse.json({ error: "Choose 7, 30 or 90 days." }, { status: 422 });
  try {
    const report = await getEngagementAnalytics(days);
    const rows: unknown[][] = [
      ["section", "date_or_path", "visitors", "views_or_downloads", "clicks", "downloads"],
      ...report.daily.map((item) => ["daily", item.day, item.visitors, item.page_views, item.clicks, item.downloads]),
      ...report.pages.map((item) => ["page", item.page_path, item.visitors, item.views, "", ""]),
      ...report.downloads.map((item) => ["download", item.target_path, "", item.downloads, "", item.downloads]),
    ];
    const output = "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");await databasePool.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'engagement.exported','website_engagement',NULL,$2::jsonb)",[session.user.id,JSON.stringify({days,records_exported:rows.length-1,format:"csv"})]);
    return new NextResponse(output, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="fpct-engagement-' + days + '-days.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Engagement export failed", error);
    return NextResponse.json({ error: "Engagement export is temporarily unavailable." }, { status: 503 });
  }
}