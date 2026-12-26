import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import { getAutomationHistory } from "@/modules/website/infrastructure/automation-runs";
import AdminText from "../AdminText";
export const dynamic="force-dynamic";

const jobs=[
 {key:"analytics_retention_daily",title:"Website analytics retention",titleSw:"Uhifadhi wa muda wa takwimu za tovuti",detail:"Deletes anonymous engagement events older than 180 days to limit retained data.",detailSw:"Hufuta matukio ya matumizi ya tovuti yaliyozidi siku 180 ili kupunguza taarifa zinazohifadhiwa.",schedule:"Daily at 08:15 Tanzania time",scheduleSw:"Kila siku saa 08:15 kwa saa za Tanzania",href:"/admin/analytics"},
 {key:"visitor_follow_up_daily",title:"Visitor follow-up reminders",titleSw:"Vikumbusho vya ufuatiliaji wa wageni",detail:"Finds visitors whose next follow-up date is due and notifies authorized church staff.",detailSw:"Hutambua wageni wanaohitaji ufuatiliaji na kuwajulisha watumishi wa kanisa walioidhinishwa.",schedule:"Daily at 08:00 Tanzania time",scheduleSw:"Kila siku saa 08:00 kwa saa za Tanzania",href:"/admin/visitors"},
 {key:"monthly_church_reports",title:"Monthly church reports",titleSw:"Ripoti za kanisa za kila mwezi",detail:"Prepares and delivers scheduled leadership and ministry reports.",detailSw:"Huandaa na kutuma ripoti za uongozi na huduma kwa ratiba.",schedule:"1st day of each month at 08:00 Tanzania time",scheduleSw:"Tarehe 1 ya kila mwezi saa 08:00 kwa saa za Tanzania",href:"/admin/reports"},
 {key:"event_waitlist_hourly",title:"Event waitlist processing",titleSw:"Uendeshaji wa orodha ya kusubiri matukio",detail:"Checks available event capacity and offers newly available places to eligible people.",detailSw:"Hukagua nafasi za matukio na kutoa nafasi zilizopatikana kwa watu wanaostahili.",schedule:"Every hour",scheduleSw:"Kila saa",href:"/admin/content"}
] as const;

function date(value:unknown){
 if(!value)return null;
 return new Intl.DateTimeFormat("en-TZ",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Dar_es_Salaam"}).format(new Date(String(value)));
}
function statusCopy(status:string){
 if(status==="succeeded")return ["Imefanikiwa","Succeeded"];
 if(status==="failed")return ["Imeshindwa","Failed"];
 if(status==="partial")return ["Imefanikiwa kwa sehemu","Partial"];
 if(status==="running")return ["Inaendelea","Running"];
 return ["Imepangwa","Scheduled"];
}
export default async function AutomationPage(){
 const session=await requireSession();
 if(!(await hasPermission(session.user.id,"settings",["read"])))redirect("/admin");
 const isSuperAdmin=session.user.role==="super_admin";
 let history:Awaited<ReturnType<typeof getAutomationHistory>>|null=null;
 try{history=await getAutomationHistory()}catch{/* Migration may not be applied yet. */}
 const latest=new Map((history??[]).map(run=>[String(run.automation_key),run]));
 return <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
  <Link href="/admin" className="text-xs text-[var(--fpct-admin-workspace-back-link)]">← <AdminText sw="Eneo la kazi" en="Workspace"/></Link>
  <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-admin-workspace-accent)]">OPERATIONS · AUTOMATION</p>
  <h1 className="mt-2 font-serif text-4xl text-[var(--fpct-admin-workspace-heading)]"><AdminText sw="Uendeshaji otomatiki" en="Automations"/></h1>
  <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Kazi zinazojirudia huendeshwa kwa ratiba ili timu itumie muda mwingi kuhudumia watu na muda mchache kurudia kazi za mfumo." en="Routine work runs in the background so the team can spend less time repeating system tasks and more time serving people."/></p>
  {!history&&<div className="mt-6 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AdminText sw="Historia ya uendeshaji haipatikani. Tekeleza uhamishaji 0038_automation_runs.sql na uhakikishe muunganisho wa hifadhidata." en="Automation history is unavailable. Apply migration 0038_automation_runs.sql and confirm the database connection."/></div>}
  {isSuperAdmin&&<section className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[var(--fpct-public-border)] bg-white p-5"><div><h2 className="font-semibold text-[var(--fpct-admin-workspace-heading)]"><AdminText sw="Historia ya matukio ya mfumo" en="System incident history"/></h2><p className="mt-1 text-xs text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Kagua hitilafu zilizohifadhiwa na utatue zilizoshughulikiwa." en="Review recorded failures and resolve incidents that have been handled."/></p></div><Link href="/admin/operations/alerts" className="border border-[var(--fpct-public-border)] px-4 py-2 text-xs font-semibold"><AdminText sw="Fungua matukio" en="View incidents"/> →</Link></section>}
  <section className="mt-7 space-y-3">{jobs.map(job=>{
   const run=latest.get(job.key),status=String(run?.status??"scheduled"),copy=statusCopy(status);
   const tone=status==="succeeded"?"border-[var(--fpct-admin-automation-success-border)] bg-[var(--fpct-admin-automation-success-surface)] text-[var(--fpct-admin-automation-success-text)]":status==="failed"?"border-red-200 bg-red-50 text-red-800":status==="partial"?"border-amber-200 bg-amber-50 text-amber-900":"border-[var(--fpct-public-border)] bg-[var(--fpct-admin-automation-idle-surface)] text-[var(--fpct-admin-automation-idle-text)]";
   return <article key={job.key} className="border border-[var(--fpct-public-border)] bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2 className="font-serif text-xl text-[var(--fpct-admin-workspace-heading)]"><AdminText sw={job.titleSw} en={job.title}/></h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--fpct-admin-workspace-muted)]"><AdminText sw={job.detailSw} en={job.detail}/></p><p className="mt-3 text-xs font-semibold text-[var(--fpct-admin-workspace-copy)]"><AdminText sw={job.scheduleSw} en={job.schedule}/></p></div><span className={"border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide "+tone}><AdminText sw={copy[0]} en={copy[1]}/></span></div>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--fpct-ministry-divider)] pt-4"><p className="text-xs text-[var(--fpct-ministry-muted-secondary)]"><AdminText sw="Mara ya mwisho:" en="Last run:"/> {date(run?.started_at)??<AdminText sw="Bado haijaendeshwa" en="Not run yet"/>}</p><Link href={job.href} className="text-xs font-semibold text-[var(--fpct-admin-automation-success-text)] underline underline-offset-4"><AdminText sw="Fungua kazi husika" en="Open related work"/> →</Link></div>
    {run?.error&&<p className="mt-3 text-xs text-red-700">{String(run.error)}</p>}
   </article>;
  })}</section>
  <p className="mt-6 text-[11px] leading-5 text-[var(--fpct-ministry-muted-secondary)]"><AdminText sw="Ratiba husimamiwa na mfumo wa deployment. Ukurasa huu unaonyesha hali na historia tu; wafanyakazi hawawezi kuanzisha kazi zilizolindwa kwa mikono. Kazi za kifedha haziwezi kuidhinisha matumizi au kuanzisha malipo." en="Schedules are managed by the deployment scheduler. This page shows status and history only; workers cannot manually trigger protected jobs. Financial automations cannot approve expenses or initiate payments."/></p>
 </main>;
}
