import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import AdminText from "@/app/admin/AdminText";
import DomainCsvImport from "@/app/admin/DomainCsvImport";

export default async function MemberImportPage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "members", ["create"]))) redirect("/admin/members");
  return <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
    <Link href="/admin/members" className="text-xs text-[var(--fpct-member-back-link)]">← <AdminText sw="Washirika" en="Members"/></Link>
    <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-member-accent)]">PEOPLE · BULK IMPORT</p>
    <h1 className="mt-2 font-serif text-4xl text-[var(--fpct-member-heading)]"><AdminText sw="Ingiza washirika kwa CSV" en="Import members by CSV"/></h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--fpct-member-muted)]"><AdminText sw="Ongeza rekodi nyingi za washirika kwa faili moja la CSV. Rekodi zilizopo hazibadilishwi, na hakuna kinachohifadhiwa kabla ya kuthibitisha matokeo ya ukaguzi." en="Add many member records from one CSV file. Existing records are never overwritten, and nothing is saved until you approve the validated preview."/></p>
    <DomainCsvImport endpoint="/api/members/import" template="/templates/members-import-template.csv"/>
  </main>;
}
