import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import FinanceCsvImport from "../FinanceCsvImport";
import AdminText from "../../AdminText";
export default async function ImportGivingPage(){
 const s=await requireSession();if(!(await hasPermission(s.user.id,"giving",["record"])))redirect("/admin/finance");
 return <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8"><Link href="/admin/finance" className="text-xs text-[#7b847c]">← Finance</Link><p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FINANCE · BULK IMPORT</p><h1 className="mt-2 font-serif text-4xl text-[#203b30]"><AdminText sw="Ingiza michango" en="Import giving records"/></h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#6c766e]"><AdminText sw="Ingiza rekodi za michango ya awali kwenye daftari. Rekodi za michango huingizwa moja kwa moja kwenye daftari kama zilizorekodiwa." en="Bring historical contributions into the ledger. Imported contributions are added to the ledger as recorded entries."/></p><FinanceCsvImport kind="giving"/></main>
}
