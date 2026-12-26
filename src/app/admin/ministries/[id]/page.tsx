import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {requireSession,hasPermission} from "@/lib/auth/guards";
import {getMinistry,getMinistryDetails,listAssignableMembers,canManageMinistry} from "@/modules/ministries/infrastructure/repository";
import MinistryDetail from "./MinistryDetail";
import AdminText from "@/app/admin/AdminText";
const ministryTypeLabels:Record<string,{sw:string;en:string}>={worship:{sw:"Ibada",en:"Worship"},discipleship:{sw:"Uanafunzi",en:"Discipleship"},outreach:{sw:"Uinjilisti",en:"Outreach"},care:{sw:"Malezi na msaada",en:"Care and support"},operations:{sw:"Uendeshaji",en:"Operations"},youth:{sw:"Vijana",en:"Youth"},children:{sw:"Watoto",en:"Children"},general:{sw:"Jumla",en:"General"}};
type P={params:Promise<{id:string}>;searchParams:Promise<{activityPage?:string}>};
export default async function MinistryPage({params,searchParams}:P){
 const s=await requireSession();
 if(!(await hasPermission(s.user.id,"ministries",["read"])))redirect("/admin");
 const [{id},query]=await Promise.all([params,searchParams]);
 const requestedActivityPage=Number(query.activityPage??1);
 if(s.user.role==="ministry_leader"&&!(await canManageMinistry(id,s.user.id)))notFound();
 const [ministry,detail,managePermission,updatePermission]=await Promise.all([
  getMinistry(id),getMinistryDetails(id,requestedActivityPage),
  hasPermission(s.user.id,"ministries",["manage_teams"]),
  hasPermission(s.user.id,"ministries",["update"]),
 ]);
 if(!ministry)notFound();
 const members=managePermission?await listAssignableMembers():[];
 const canManage=managePermission;
 const canUpdate=updatePermission; return <main className="min-h-screen bg-[var(--fpct-ministry-page)] px-5 py-10 text-[var(--fpct-ministry-text)] sm:px-8"><div className="mx-auto max-w-6xl"><Link href="/admin/ministries" className="text-xs text-[var(--fpct-ministry-back-link)]">← <AdminText sw="Huduma zote" en="All ministries"/></Link><div className="mt-7"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[var(--fpct-ministry-accent)]">{ministry.ministry_number} · {ministryTypeLabels[ministry.ministry_type] ? <AdminText sw={ministryTypeLabels[ministry.ministry_type].sw} en={ministryTypeLabels[ministry.ministry_type].en}/> : ministry.ministry_type}</p><h1 className="mt-2 font-serif text-5xl">{ministry.name}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--fpct-ministry-muted)]">{ministry.description||<AdminText sw="Hakuna maelezo yaliyorekodiwa." en="No description recorded."/>}</p>{ministry.meeting_schedule&&<p className="mt-3 text-xs text-[var(--fpct-ministry-status-copy)]"><AdminText sw="Ratiba:" en="Meeting:"/> {ministry.meeting_schedule}</p>}</div><MinistryDetail ministry={ministry} initialAssignments={detail.assignments} initialActivities={detail.activities} activityPagination={detail.activityPagination} initialSummary={detail.summary} members={members} canManage={canManage} canUpdate={canUpdate}/></div></main>;
}
