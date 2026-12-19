import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import { listMemberAnnouncements } from "@/modules/communication/infrastructure/announcement-targeting";
export const runtime="nodejs";
export default async function AnnouncementsPage(){
 const session=await requireSession();
 if(!(await hasPermission(session.user.id,"announcements",["read"]))) redirect("/member");
 const announcements=await listMemberAnnouncements(session.user.id);
 return <main className="min-h-screen bg-[#f4f6f1] px-5 py-12 text-[#263b30] sm:px-8"><div className="mx-auto max-w-4xl">
  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dfe4dc] pb-6"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p><h1 className="mt-3 font-serif text-4xl">{session.user.role==="member"?"Ubao wa matangazo":"Church announcements"}</h1><p className="mt-2 text-sm text-[#6c766e]">Taarifa rasmi kwa washirika waliosajiliwa.</p></div><Link href="/member" className="rounded-lg bg-[#173d30] px-4 py-3 text-xs font-semibold text-white">Rudi kwenye portal</Link></div>
  <div className="mt-8 divide-y divide-[#e2e7df] rounded-xl border border-[#e1e3dc] bg-white px-6">{announcements.map(a=><article key={a.id} className="py-7"><p className="text-xs text-[#a18450]">{new Date(a.publish_at||a.created_at).toLocaleDateString("sw-TZ",{day:"numeric",month:"long",year:"numeric"})}</p><h2 className="mt-2 font-serif text-2xl text-[#263b30]">{a.title_sw||a.title}</h2>{a.title_sw&&a.title_sw!==a.title&&<p className="mt-1 text-sm text-[#667168]">{a.title}</p>}<p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[#4e5e52]">{a.body_sw||a.body}</p>{a.body_sw&&a.body_sw!==a.body&&<p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[#4e5e52]">{a.body}</p>}</article>)}{!announcements.length&&<p className="py-10 text-sm text-[#667168]">Hakuna tangazo jipya kwa sasa.</p>}</div>
 </div></main>;
}
