import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { MemberForm } from "@/modules/members/presentation/MemberForm";
import AdminText from "@/app/admin/AdminText";

export default async function NewMemberPage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "members", ["create"]))) redirect("/admin/members");
  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/admin/members" className="text-xs text-[#7b847c] hover:text-[#173d30]">← <AdminText sw="Rudi kwa washirika" en="Back to members"/></Link>
        <p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[#a18450]"><AdminText sw="Usajili wa washirika" en="Member registration"/></p>
        <h1 className="mt-2 font-serif text-5xl tracking-tight text-[#203b30]"><AdminText sw="Sajili mshirika" en="Add a member"/></h1>
        <p className="mt-3 mb-9 max-w-xl text-sm leading-6 text-[#6c766e]"><AdminText sw="Rekodi ya ushirika itahifadhiwa kwanza. Kwa wasimamizi wa kanisa, ikiwa barua pepe imejazwa, akaunti ya kuingia itaunganishwa na mwaliko wa kuweka nenosiri utatumwa." en="The church membership record is saved first. For church administrators, an email address triggers portal account creation, automatic record linking and a password setup invitation."/></p>
        <div className="border border-[#e1e3dc] bg-white p-5 sm:p-8">
          <MemberForm mode="create" canInviteAccount={["super_admin", "church_admin"].includes(session.user.role ?? "")} canManagePrivateFields={["super_admin", "church_admin", "pastor"].includes(session.user.role ?? "")}/>
        </div>
      </div>
    </main>
  );
}
