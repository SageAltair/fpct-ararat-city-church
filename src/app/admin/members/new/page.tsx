import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { MemberForm } from "@/modules/members/presentation/MemberForm";
import AdminText from "@/app/admin/AdminText";

export default async function NewMemberPage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "members", ["create"]))) redirect("/admin/members");
  return (
    <main className="min-h-screen bg-[var(--fpct-member-page)] px-5 py-10 text-[var(--fpct-member-text)] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/admin/members" className="text-xs text-[var(--fpct-member-back-link)] hover:text-[var(--fpct-member-brand)]">← <AdminText sw="Rudi kwa washirika" en="Back to members"/></Link>
        <p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[var(--fpct-member-accent)]"><AdminText sw="Usajili wa washirika" en="Member registration"/></p>
        <h1 className="mt-2 font-serif text-5xl tracking-tight text-[var(--fpct-member-heading)]"><AdminText sw="Sajili mshirika" en="Add a member"/></h1>
        <p className="mt-3 mb-9 max-w-xl text-sm leading-6 text-[var(--fpct-member-muted)]"><AdminText sw="Rekodi ya ushirika itahifadhiwa kwanza. Kwa wasimamizi wa kanisa, ikiwa barua pepe imejazwa, akaunti ya kuingia itaunganishwa na mwaliko wa kuweka nenosiri utatumwa." en="The church membership record is saved first. For church administrators, an email address triggers portal account creation, automatic record linking and a password setup invitation."/></p>
        <div className="border border-[var(--fpct-member-border)] bg-white p-5 sm:p-8">
          <MemberForm mode="create" canInviteAccount={["super_admin", "church_admin"].includes(session.user.role ?? "")} canManagePrivateFields={["super_admin", "church_admin", "pastor"].includes(session.user.role ?? "")}/>
        </div>
      </div>
    </main>
  );
}
