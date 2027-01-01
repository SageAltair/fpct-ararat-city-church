import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import { listMemberAnnouncementsPage } from "@/modules/communication/infrastructure/announcement-targeting";
export const runtime="nodejs";
const pageSize=20;
export default async function AnnouncementsPage({searchParams}:{searchParams:Promise<{page?:string}>}){
 const session=await requireSession();
 if(!(await hasPermission(session.user.id,"announcements",["read"]))) redirect("/member");
 const params=await searchParams;
 const requested=Number(params.page??1);
 const requestedPage=Number.isInteger(requested)&&requested>0?Math.min(requested,100000):1;
 let result=await listMemberAnnouncementsPage(session.user.id,pageSize,(requestedPage-1)*pageSize);
 const pageCount=Math.max(1,Math.ceil(result.total/pageSize));
 const pageNo=Math.min(requestedPage,pageCount);
 if(pageNo!==requestedPage) result=await listMemberAnnouncementsPage(session.user.id,pageSize,(pageNo-1)*pageSize);
 const announcements=result.rows;
 const previousHref=pageNo>1?"/announcements?page="+(pageNo-1):null;
 const nextHref=pageNo<pageCount?"/announcements?page="+(pageNo+1):null;
 const first=result.total===0?0:(pageNo-1)*pageSize+1;
 const last=Math.min(pageNo*pageSize,result.total);
 return <main className="min-h-screen bg-[#f4f6f1] px-5 py-12 text-[#263b30] sm:px-8"><div className="mx-auto max-w-4xl">
  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dfe4dc] pb-6"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p><h1 className="mt-3 font-serif text-4xl">{session.user.role==="member"?"Ubao wa matangazo":"Church announcements"}</h1><p className="mt-2 text-sm text-[#6c766e]">Taarifa rasmi kwa washirika waliosajiliwa.</p></div><Link href="/member" className="rounded-lg bg-[#173d30] px-4 py-3 text-xs font-semibold text-white">Rudi kwenye portal</Link></div>
  <div className="mt-8 divide-y divide-[#e2e7df] rounded-xl border border-[#e1e3dc] bg-white px-6">{announcements.map(a=><article key={a.id} className="py-7"><p className="text-xs text-[#a18450]">{new Date(a.publish_at||a.created_at).toLocaleDateString("sw-TZ",{day:"numeric",month:"long",year:"numeric"})}</p><h2 className="mt-2 min-w-0 font-serif text-2xl text-[#263b30] [overflow-wrap:anywhere]">{a.title_sw||a.title}</h2>{a.title_sw&&a.title_sw!==a.title&&<p className="mt-1 min-w-0 text-sm text-[#667168] [overflow-wrap:anywhere]">{a.title}</p>}<p className="mt-4 min-w-0 whitespace-pre-wrap text-sm leading-7 text-[#4e5e52] [overflow-wrap:anywhere]">{a.body_sw||a.body}</p>{a.body_sw&&a.body_sw!==a.body&&<p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[#4e5e52]">{a.body}</p>}</article>)}{!announcements.length&&<p className="py-10 text-sm text-[#667168]">Hakuna tangazo jipya kwa sasa.</p>}</div>
  {result.total>0&&<nav aria-label="Kurasa za matangazo" className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm"><p className="text-xs text-[#6c766e]">Matangazo {first}–{last} kati ya {result.total} · Ukurasa {pageNo}/{pageCount}</p><div className="flex gap-2">{previousHref&&<Link href={previousHref} className="rounded-lg border border-[#dfe4dc] bg-white px-4 py-2">Yaliyotangulia</Link>}{nextHref&&<Link href={nextHref} className="rounded-lg border border-[#dfe4dc] bg-white px-4 py-2">Yanayofuata</Link>}</div></nav>}
 </div></main>;
}
