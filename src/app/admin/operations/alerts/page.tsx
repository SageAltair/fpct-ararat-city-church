import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/guards";
import { databasePool } from "@/lib/auth";
import { listOperationalAlertIncidents, type OperationalAlertStatusFilter } from "@/lib/observability/operational-alert-repository";
import AdminText from "../../AdminText";
import ResolveAlertButton from "./ResolveAlertButton";
export const dynamic = "force-dynamic";
type Search = { status?: string; page?: string };
const labels: Record<string,[string,string]> = {
 scheduled_job_failed:["Scheduled job failed","Kazi iliyoratibiwa imeshindwa"],
 email_webhook_failed:["Email webhook failed","Webhook ya barua pepe imeshindwa"],
 email_campaign_delivery_failed:["Email campaign delivery failed","Utumaji wa kampeni ya barua pepe umeshindwa"],
 media_storage_failed:["Media storage failed","Hifadhi ya maudhui imeshindwa"],
 health_check_failed:["Dependency health check failed","Ukaguzi wa huduma tegemezi umeshindwa"]
};
const routes: Record<string,[string,string]> = {
 infrastructure:["Infrastructure","Miundombinu"],
 "scheduled-operations":["Scheduled operations","Kazi zilizoratibiwa"],
 communications:["Communications","Mawasiliano"],
 "content-operations":["Content operations","Uendeshaji wa maudhui"]
};
function date(value:string){return new Intl.DateTimeFormat("en-TZ",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Dar_es_Salaam"}).format(new Date(value))}
export default async function OperationalAlertsPage({searchParams}:{searchParams:Promise<Search>}){
 const session=await requireSession();if(session.user.role!=="super_admin")redirect("/admin");
 const params=await searchParams,status:OperationalAlertStatusFilter=params.status==="resolved"||params.status==="all"?params.status:"open";
 const n=Number(params.page??1),requested=Number.isInteger(n)&&n>0?Math.min(n,100000):1;
 const result=await listOperationalAlertIncidents(databasePool,status,requested,25),pages=Math.max(1,Math.ceil(result.total/result.pageSize));
 const href=(filter:OperationalAlertStatusFilter,p:number)=>"/admin/operations/alerts?"+new URLSearchParams({status:filter,page:String(p)}).toString();
 return <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
 <Link href="/admin/automation" className="text-xs text-[var(--fpct-admin-workspace-back-link)]">← <AdminText sw="Rudi kwenye uendeshaji otomatiki" en="Back to automations"/></Link>
 <header className="mt-7"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-admin-workspace-accent)]">OPERATIONS · INCIDENTS</p><h1 className="mt-2 font-serif text-4xl text-[var(--fpct-admin-workspace-heading)]"><AdminText sw="Matukio ya kiutendaji" en="Operational incidents"/></h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Historia ya hitilafu za mfumo. Maudhui ya watumiaji na taarifa za siri hazihifadhiwi kwenye rekodi hizi." en="A durable history of system failures. User content and confidential information are not stored in these records."/></p></header>
 <section className="mt-7 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--fpct-public-border)] pb-4"><div className="flex flex-wrap gap-2 text-xs">{(["open","resolved","all"] as const).map(v=><Link key={v} href={href(v,1)} className={status===v?"border border-[var(--fpct-admin-workspace-action)] bg-[var(--fpct-admin-workspace-action)] px-4 py-2 text-white":"border border-[var(--fpct-public-border)] px-4 py-2 text-[var(--fpct-admin-workspace-copy)]"}>{v==="open"?<AdminText sw="Zilizo wazi" en="Open"/>:v==="resolved"?<AdminText sw="Zilizotatuliwa" en="Resolved"/>:<AdminText sw="Zote" en="All"/>}</Link>)}</div><p className="text-xs text-[var(--fpct-admin-workspace-muted)]">{result.total} <AdminText sw="matukio" en="incidents"/></p></section>
 <section className="mt-5 space-y-3">{result.incidents.map(i=>{const ev=labels[i.event]??[i.event,i.event],rt=routes[i.route]??[i.route,i.route];return <article key={i.id} className="border border-[var(--fpct-public-border)] bg-white p-5 sm:p-6">
 <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className={i.severity==="critical"?"border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-bold uppercase text-red-800":"border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold uppercase text-amber-900"}>{i.severity}</span><span className="text-[10px] uppercase tracking-wide text-[var(--fpct-admin-workspace-muted)]">{i.status==="open"?<AdminText sw="Wazi" en="Open"/>:<AdminText sw="Imetatuliwa" en="Resolved"/>}</span></div><h2 className="mt-3 font-serif text-xl text-[var(--fpct-admin-workspace-heading)]"><AdminText sw={ev[1]} en={ev[0]}/></h2><p className="mt-1 text-xs text-[var(--fpct-admin-workspace-muted)]">{i.operation.replaceAll("_"," ")}</p></div><p className="text-xs font-semibold text-[var(--fpct-admin-workspace-copy)]"><AdminText sw={rt[1]} en={rt[0]}/></p></div>
 <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--fpct-ministry-divider)] pt-4 text-xs sm:grid-cols-4"><div><dt className="text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Mara zilizotokea" en="Occurrences"/></dt><dd className="mt-1 font-semibold tabular-nums">{i.occurrenceCount.toLocaleString("en-US")}</dd></div><div><dt className="text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Mara ya kwanza" en="First seen"/></dt><dd className="mt-1 font-medium">{date(i.firstSeenAt)}</dd></div><div><dt className="text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Mara ya mwisho" en="Last seen"/></dt><dd className="mt-1 font-medium">{date(i.lastSeenAt)}</dd></div><div><dt className="text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Hali ya taarifa" en="Notification status"/></dt><dd className="mt-1 font-semibold">{i.status==="resolved"?<AdminText sw="Tukio limetatuliwa" en="Resolved"/>:i.notificationEligible?<AdminText sw="Tayari kutaarifiwa" en="Eligible"/>:<AdminText sw="Muda wa kusubiri" en="Cooldown active"/>}</dd><dd className="mt-1 text-[11px] text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Taarifa ya mwisho:" en="Last notified:"/> {i.lastNotifiedAt?date(i.lastNotifiedAt):<AdminText sw="Haijatumwa" en="Not sent"/>}</dd></div></dl>
 <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--fpct-ministry-divider)] pt-4"><p className="break-all font-mono text-[10px] text-[var(--fpct-ministry-muted-secondary)]">{i.deduplicationKey}</p>{i.status==="open"?<ResolveAlertButton id={i.id}/>:i.resolvedAt&&<p className="text-xs text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Imetatuliwa:" en="Resolved:"/> {date(i.resolvedAt)}</p>}</div></article>})}
 {!result.incidents.length&&<div className="border border-[var(--fpct-public-border)] bg-white p-10 text-center text-sm text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Hakuna matukio katika kichujio hiki." en="No incidents in this filter."/></div>}</section>
 <nav className="mt-6 flex items-center justify-between text-xs"><span className="text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Ukurasa" en="Page"/> {result.page}/{pages}</span><div className="flex gap-2">{result.page>1&&<Link className="border border-[var(--fpct-public-border)] px-4 py-2" href={href(status,result.page-1)}><AdminText sw="Iliyotangulia" en="Previous"/></Link>}{result.page<pages&&<Link className="border border-[var(--fpct-public-border)] px-4 py-2" href={href(status,result.page+1)}><AdminText sw="Inayofuata" en="Next"/></Link>}</div></nav>
 <p className="mt-6 text-[11px] leading-5 text-[var(--fpct-ministry-muted-secondary)]"><AdminText sw="Kutatua tukio hufunga rekodi ya sasa tu. Hitilafu ikitokea tena, rekodi hiyo itafunguliwa upya. Kutatua tukio hakuthibitishi kuwa huduma ya nje imerejea." en="Resolving an incident closes the current record only. A later occurrence reopens it. Resolution does not prove that an external service has recovered."/></p></main>;
}
