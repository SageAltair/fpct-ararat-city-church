import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { getChurchSettings } from "@/modules/church-profile/infrastructure/repository";
import ChurchSettingsForm from "./ChurchSettingsForm";
import AdminText from "../AdminText";

export const runtime="nodejs";
export default async function ChurchSettingsPage(){
 const session=await requireSession();
 const [canRead,canUpdate]=await Promise.all([hasPermission(session.user.id,"settings",["read"]),hasPermission(session.user.id,"settings",["update"])]);
 if(!canRead)redirect("/admin");
 const settings=await getChurchSettings();
 if(!settings)throw new Error("Church settings are not initialized. Apply database migrations first.");
 return <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8"><div className="mx-auto max-w-5xl">
  <Link href="/admin" className="text-xs text-[#7b847c]"><AdminText sw="Eneo la kazi la kanisa" en="Church workspace"/></Link>
  <p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[#a18450]"><AdminText sw="USIMAMIZI WA MFUMO" en="SYSTEM MANAGEMENT"/></p>
  <h1 className="mt-2 font-serif text-5xl"><AdminText sw="Mipangilio ya kanisa" en="Church settings"/></h1>
  <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c766e]"><AdminText sw="Simamia jina, mawasiliano, lugha na utambulisho wa FPCT Ararat City Church. Taarifa za msingi huonekana pia kwenye tovuti ya umma." en="Manage the church name, contact details, language and identity. Public-facing details are also used on the church website."/></p>
  <ChurchSettingsForm initial={Object.fromEntries(Object.entries(settings).map(([key,value])=>[key,value==null?"":String(value)]))} canUpdate={canUpdate}/>
 </div></main>;
}