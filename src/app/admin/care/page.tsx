import Link from "next/link";
import {redirect} from "next/navigation";
import {requireSession,hasPermission} from "@/lib/auth/guards";
import {listPrayerRequestsPage,listPastoralCasesPage,listCareMembers,listCareStaff,listDiscipleship} from "@/modules/care/infrastructure/repository";
import {recordCareAccess} from "@/modules/care/infrastructure/audit";
import CareWorkspace from "@/modules/care/presentation/CareWorkspace";
import AdminText from "@/app/admin/AdminText";

const emptyPage = <T,>() => ({items:[] as T[],total:0,page:1,pageSize:20,totalPages:1});
const requestedPage = (value?:string) => {
 const parsed=Number.parseInt(value??"1",10);
 return Number.isFinite(parsed)?Math.max(1,parsed):1;
};

type SearchParams={prayerPage?:string;casePage?:string};

export default async function CarePage({searchParams}:{searchParams:Promise<SearchParams>}){
 const s=await requireSession();
 const params=await searchParams;
 const prayerPage=requestedPage(params.prayerPage);
 const casePage=requestedPage(params.casePage);
 const [prayerRead,prayerReadOwn,prayerCreate,prayerUpdate,caseRead,caseCreate,caseUpdate,discipleshipRead,discipleshipCreate,discipleshipManage]=await Promise.all([
  hasPermission(s.user.id,"prayer_requests",["read"]),
  hasPermission(s.user.id,"prayer_requests",["read_own"]),
  hasPermission(s.user.id,"prayer_requests",["create"]),
  hasPermission(s.user.id,"prayer_requests",["update"]),
  hasPermission(s.user.id,"pastoral_care",["read"]),
  hasPermission(s.user.id,"pastoral_care",["create"]),
  hasPermission(s.user.id,"pastoral_care",["update"]),
  hasPermission(s.user.id,"discipleship",["read"]),
  hasPermission(s.user.id,"discipleship",["create"]),
  hasPermission(s.user.id,"discipleship",["manage_enrollments"]),
 ]);
 const ownPrayerWorkspace=s.user.role!=="member"&&prayerReadOwn;
 if(!prayerRead&&!ownPrayerWorkspace&&!caseRead&&!discipleshipRead)redirect("/admin");
 const [prayers,cases,members,staff,discipleship]=await Promise.all([
  prayerRead
   ? listPrayerRequestsPage(undefined,s.user.role==="church_admin"?"leadership":undefined,prayerPage)
   : ownPrayerWorkspace
    ? listPrayerRequestsPage(s.user.id,undefined,prayerPage)
    : Promise.resolve(emptyPage<never>()),
  caseRead?listPastoralCasesPage(s.user.id,casePage):Promise.resolve(emptyPage<never>()),
  caseCreate||discipleshipManage?listCareMembers():Promise.resolve([]),
  prayerUpdate||caseCreate||caseUpdate?listCareStaff():Promise.resolve([]),
  discipleshipRead?listDiscipleship():Promise.resolve({paths:[],enrollments:[]}),
 ]);
 await Promise.all([
  prayerRead||ownPrayerWorkspace
   ? recordCareAccess(s.user.id,"prayer_requests",{access_scope:prayerRead?"authorized_staff":"own_requests",records_returned:prayers.items.length,records_total:prayers.total,page:prayers.page})
   : Promise.resolve(),
  caseRead?recordCareAccess(s.user.id,"pastoral_cases",{records_returned:cases.items.length,records_total:cases.total,page:cases.page}):Promise.resolve(),
  discipleshipRead?recordCareAccess(s.user.id,"discipleship_records",{enrollments_returned:discipleship.enrollments.length,paths_returned:discipleship.paths.length}):Promise.resolve(),
 ]);
 return <main className="min-h-screen bg-[var(--fpct-admin-workspace-page)] px-5 py-10 text-[var(--fpct-admin-workspace-text)] sm:px-8"><div className="mx-auto max-w-7xl"><Link href="/admin" className="text-xs text-[var(--fpct-admin-workspace-back-link)]">? <AdminText sw="Eneo la kazi la kanisa" en="Church workspace"/></Link><p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[var(--fpct-admin-workspace-accent)]"><AdminText sw="Malezi, maombi na ukuaji wa kiroho" en="Care, prayer and spiritual formation"/></p><h1 className="mt-2 font-serif text-5xl"><AdminText sw="Malezi ya kichungaji" en="Pastoral care"/></h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Rekodi makini za maombi, msaada wa kichungaji na safari ya uanafunzi ya kila mshirika. Taarifa nyeti zinaonekana kwa viongozi wa kichungaji walioidhinishwa pekee." en="A careful record of prayer, pastoral support and each member?s discipleship journey. Sensitive records are restricted to authorized pastoral roles."/></p><Link href="/admin/audit" className="mt-4 inline-flex border border-[var(--fpct-admin-workspace-history-border)] bg-white px-4 py-2 text-xs font-semibold"><AdminText sw="Historia ya ufikiaji na mabadiliko" en="Access and change history"/> ?</Link><CareWorkspace prayers={prayers} cases={cases} prayerPage={prayers.page} casePage={cases.page} members={members} staff={staff} paths={discipleship.paths} enrollments={discipleship.enrollments} permissions={{prayerCreate,prayerUpdate,caseCreate,caseUpdate,discipleshipCreate,discipleshipManage}}/></div></main>;
}
