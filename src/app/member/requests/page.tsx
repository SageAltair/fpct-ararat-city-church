import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import { listMyServiceRequests } from "@/modules/service-requests/infrastructure/repository";
import MemberServiceRequestCenter from "@/modules/service-requests/presentation/MemberServiceRequestCenter";
export const runtime="nodejs";
export default async function MemberRequestsPage(){const session=await requireSession();if(!(await hasPermission(session.user.id,"service_requests",["create"])))redirect("/member");const requests=await listMyServiceRequests(session.user.id);return <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#263b30] sm:px-8"><div className="mx-auto max-w-6xl"><Link href="/member" className="text-xs text-[#7b847c]">← Rudi kwenye dashibodi</Link><header className="mt-7 border-b border-[#dfe4dc] pb-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p><h1 className="mt-2 font-serif text-4xl">Huduma na maombi</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[#6c766e]">Tuma maombi ya huduma za kanisa na ufuatilie hatua zake bila kufika ofisini. Taarifa zako binafsi zitaonekana kwa viongozi wenye ruhusa husika pekee.</p></header><MemberServiceRequestCenter requests={requests}/></div></main>}
