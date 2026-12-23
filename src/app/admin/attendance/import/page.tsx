import Link from "next/link";
import {redirect} from "next/navigation";
import {requireSession,hasPermission} from "@/lib/auth/guards";
import {listAttendanceSessions} from "@/modules/attendance/infrastructure/repository";
import AdminText from "@/app/admin/AdminText";

export default async function AttendanceImportPage(){
 const session=await requireSession();
 const [canRecord,canCreate]=await Promise.all([
  hasPermission(session.user.id,"attendance",["record"]),
  hasPermission(session.user.id,"attendance",["update"]),
 ]);
 if(!canRecord)redirect("/admin/attendance");
 const sessions=await listAttendanceSessions("");
 const openSessions=sessions.filter(item=>item.status==="open");
 return <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
  <div className="mx-auto max-w-4xl">
   <Link href="/admin/attendance" className="text-xs text-[#7b847c]">← <AdminText sw="Rudi kwenye mahudhurio" en="Back to attendance"/></Link>
   <h1 className="mt-7 font-serif text-4xl"><AdminText sw="Ingiza mahudhurio kwa CSV" en="Import attendance from CSV"/></h1>
   <p className="mt-2 text-sm leading-6 text-[#6c766e]"><AdminText sw="Chagua kipindi kilicho wazi ambacho rejesta yake itapokea rekodi. Kila faili huingizwa kwenye kipindi kimoja tu." en="Choose an open session to receive the records. Each CSV import belongs to one session only."/></p>
   {openSessions.length>0?<div className="mt-7 divide-y divide-[#e7e9e2] border-y border-[#e1e3dc] bg-white">
    {openSessions.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
     <div><p className="text-[10px] uppercase tracking-widest text-[#a18450]">{item.session_number} · {item.session_date}</p><h2 className="mt-1 font-serif text-xl">{item.title}</h2><p className="mt-1 text-xs text-[#7b847c]">{item.attendance_count} <AdminText sw="waliosajiliwa" en="already checked in"/></p></div>
     <Link href={"/admin/attendance/"+item.id+"/import"} className="bg-[#173d30] px-5 py-3 text-xs font-semibold text-white"><AdminText sw="Chagua kipindi" en="Choose session"/></Link>
    </div>)}
   </div>:<div className="mt-7 border border-[#e1e3dc] bg-white p-7">
    <h2 className="font-serif text-2xl"><AdminText sw="Hakuna kipindi kilicho wazi" en="No open attendance sessions"/></h2>
    <p className="mt-2 text-sm leading-6 text-[#6c766e]"><AdminText sw="Kwanza unda kipindi kipya au fungua kipindi kilichopo. Kisha rudi hapa kuchagua rejesta ya kuingizia CSV." en="Create a new session or open an existing one first. Then return here to choose its register for CSV import."/></p>
    {canCreate&&<Link href="/admin/attendance/new" className="mt-5 inline-flex bg-[#173d30] px-5 py-3 text-xs font-semibold text-white"><AdminText sw="Unda kipindi" en="Create session"/></Link>}
   </div>}
   <p className="mt-5 text-[11px] leading-5 text-[#899188]"><AdminText sw="Kiolezo kinaweza kutumia member_number, visitor_number au attendee_name. Kila mshiriki lazima awe na njia moja tu ya utambulisho. Rekodi zinazojirudia huzuiwa." en="The template accepts member_number, visitor_number or attendee_name. Each attendee must have exactly one identifier. Duplicate check-ins are rejected."/></p>
  </div>
 </main>;
}
