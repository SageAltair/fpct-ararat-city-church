import { createHash } from "node:crypto";
import { databasePool } from "@/lib/auth";

export type EngagementEventType = "page_view" | "click" | "resource_view" | "download";

export async function recordEngagementEvent(input: { eventType: EngagementEventType; pagePath: string; targetPath: string | null; visitorToken: string }) {
 const visitorHash=createHash("sha256").update(input.visitorToken).digest("hex");
 await databasePool.query(`INSERT INTO app.web_engagement_events(event_type,page_path,target_path,visitor_hash)
 SELECT $1,$2,$3,$4 WHERE (SELECT count(*) FROM app.web_engagement_events WHERE visitor_hash=$4 AND created_at>now()-interval '1 minute')<60`,
 [input.eventType,input.pagePath,input.targetPath,visitorHash]);
}

export async function getEngagementAnalytics(days=30) {
 const safeDays=Math.max(7,Math.min(90,Math.trunc(days)));
 const [summary,daily,pages,downloads]=await Promise.all([
  databasePool.query(`SELECT count(*) FILTER(WHERE event_type='page_view')::int AS page_views,
   count(DISTINCT visitor_hash) FILTER(WHERE event_type='page_view')::int AS visitors,
   count(*) FILTER(WHERE event_type='click')::int AS clicks,
   count(*) FILTER(WHERE event_type='resource_view')::int AS resource_views,
   count(*) FILTER(WHERE event_type='download')::int AS downloads
   FROM app.web_engagement_events WHERE created_at>=now()-($1::text||' days')::interval`,[safeDays]),
  databasePool.query(`SELECT to_char(days.day,'YYYY-MM-DD') AS day,coalesce(e.page_views,0)::int AS page_views,
   coalesce(e.visitors,0)::int AS visitors,coalesce(e.clicks,0)::int AS clicks,coalesce(e.downloads,0)::int AS downloads
   FROM generate_series((now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date-($1::int-1),(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date,interval '1 day') AS days(day)
   LEFT JOIN LATERAL (SELECT count(*) FILTER(WHERE event_type='page_view') AS page_views,
    count(DISTINCT visitor_hash) FILTER(WHERE event_type='page_view') AS visitors,
    count(*) FILTER(WHERE event_type='click') AS clicks,count(*) FILTER(WHERE event_type='download') AS downloads
    FROM app.web_engagement_events x WHERE x.created_at >= (days.day::date::timestamp AT TIME ZONE 'Africa/Dar_es_Salaam') AND x.created_at < ((days.day::date+1)::timestamp AT TIME ZONE 'Africa/Dar_es_Salaam')) e ON true ORDER BY day`,[safeDays]),
  databasePool.query(`SELECT page_path,count(*)::int AS views,count(DISTINCT visitor_hash)::int AS visitors
   FROM app.web_engagement_events WHERE event_type='page_view' AND created_at>=now()-($1::text||' days')::interval
   GROUP BY page_path ORDER BY views DESC LIMIT 10`,[safeDays]),
  databasePool.query(`SELECT target_path,count(*)::int AS downloads FROM app.web_engagement_events
   WHERE event_type='download' AND target_path IS NOT NULL AND created_at>=now()-($1::text||' days')::interval
   GROUP BY target_path ORDER BY downloads DESC LIMIT 10`,[safeDays])
 ]);
 return {days:safeDays,summary:summary.rows[0],daily:daily.rows,pages:pages.rows,downloads:downloads.rows};
}

export async function cleanupEngagementEvents(){
 try{const result=await databasePool.query("DELETE FROM app.web_engagement_events WHERE created_at < now()-interval '180 days'");return result.rowCount??0}
 catch(error){if((error as {code?:string}).code==="42P01")return 0;throw error}
}
