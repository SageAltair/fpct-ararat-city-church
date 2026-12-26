import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession,hasPermission } from "@/lib/auth/guards";
import FinanceCsvImport from "../FinanceCsvImport";
import AdminText from "../../AdminText";
export default async function ImportExpensesPage(){
 const s=await requireSession();if(!(await hasPermission(s.user.id,"expenses",["create"])))redirect("/admin/finance");
 return <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8"><Link href="/admin/finance" className="text-xs text-[var(--fpct-admin-workspace-back-link)]">â† Finance</Link><p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-admin-workspace-accent)]">FINANCE Â· BULK IMPORT</p><h1 className="mt-2 font-serif text-4xl text-[var(--fpct-admin-workspace-heading)]"><AdminText sw="Ingiza matumizi" en="Import expenses"/></h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--fpct-admin-workspace-muted)]"><AdminText sw="Ingiza rekodi za matumizi ya awali. Kila matumizi yanayoingizwa hubaki yanasubiri idhini huru. Hakuna matumizi yanayowekwa kuwa yamelipwa kupitia uingizaji." en="Bring historical expenditure into the ledger. Every imported expense remains submitted for independent approval. No expense is marked paid by import."/></p><FinanceCsvImport kind="expenses"/></main>
}
