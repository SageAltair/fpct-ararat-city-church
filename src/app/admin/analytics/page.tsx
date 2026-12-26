import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import { getEngagementAnalytics } from "@/modules/website/infrastructure/engagement-analytics";
import EngagementAnalyticsClient from "./EngagementAnalyticsClient";
import AdminText from "../AdminText";
export const dynamic="force-dynamic";
export default async function EngagementAnalyticsPage(){
 const session=await requireSession();const role=String(session.user.role??"");if(!["super_admin","church_admin"].includes(role))redirect("/admin");const canExport=await hasPermission(session.user.id,"reports",["export"]);
 let analytics=null;try{analytics=await getEngagementAnalytics(30)}catch{/* migration pending */}
 return <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
  <div className="mb-7"><Link href="/admin" className="text-xs text-[var(--fpct-analytics-back-link)]">← <AdminText sw="Eneo la kazi" en="Workspace"/></Link>
   <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-analytics-accent)]"><AdminText sw="USHIRIKI WA TOVUTI" en="DIGITAL ENGAGEMENT"/></p>
   <h1 className="mt-2 font-serif text-4xl text-[var(--fpct-analytics-heading)]"><AdminText sw="Takwimu za matumizi ya tovuti" en="Engagement analytics"/></h1>
   <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--fpct-analytics-body)]"><AdminText sw="Fuatilia jinsi watu wanavyogundua, kutembelea na kutumia tovuti ya kanisa. Takwimu za ndani zisizokusanya utambulisho binafsi." en="See how people discover, explore and use the church website. Anonymous, first-party measurement only."/></p></div>
  {analytics?<EngagementAnalyticsClient initial={analytics} canExport={canExport}/>:<section className="border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><AdminText sw="Hifadhi ya takwimu haijawa tayari. Tekeleza uhamishaji 0037_engagement_analytics.sql kisha pakia ukurasa upya." en="Analytics storage is not ready. Apply migration 0037_engagement_analytics.sql, then refresh."/></section>}
 </main>
}
