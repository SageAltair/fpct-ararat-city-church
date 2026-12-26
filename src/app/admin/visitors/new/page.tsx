import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { VisitorForm } from "@/modules/visitors/presentation/VisitorForm";
import AdminText from "@/app/admin/AdminText";

export default async function NewVisitorPage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "visitors", ["create"]))) redirect("/admin");
  return <main className="min-h-screen bg-[var(--fpct-visitor-page)] px-5 py-10 text-[var(--fpct-visitor-text)] sm:px-8"><div className="mx-auto max-w-4xl"><Link href="/admin/visitors" className="text-xs text-[var(--fpct-visitor-muted-faint)]">← <AdminText sw="Rudi kwa wageni" en="Back to visitors"/></Link><p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[var(--fpct-visitor-accent)]"><AdminText sw="Watu na malezi ya kichungaji" en="People and pastoral care"/></p><h1 className="mt-2 font-serif text-5xl text-[var(--fpct-visitor-heading)]"><AdminText sw="Sajili mgeni" en="Register a visitor"/></h1><p className="mt-3 text-sm text-[var(--fpct-visitor-muted-base)]"><AdminText sw="Rekodi taarifa muhimu, heshimu mapendeleo ya mawasiliano na weka wazi hatua inayofuata." en="Capture the essentials, respect their contact preferences, and make the next step clear."/></p><div className="mt-8 border border-[var(--fpct-visitor-border)] bg-white p-5 sm:p-8"><VisitorForm/></div></div></main>;
}
