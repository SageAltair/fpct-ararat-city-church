import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { MemberSelfProfile } from "@/modules/members/presentation/MemberSelfProfile";
import AccountSecurity from "@/modules/members/presentation/AccountSecurity";
import { databasePool } from "@/lib/auth";

export const runtime = "nodejs";

export default async function MemberProfilePage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "members", ["read_own"]))) redirect("/admin");
  const member = await databasePool.query(
    "SELECT preferred_locale FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1",
    [session.user.id],
  );
  const english = member.rows[0]?.preferred_locale === "en";
  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-12 text-[#263b30] sm:px-8">
      <div className="mx-auto max-w-3xl border border-[#e1e3dc] bg-white p-6 sm:p-10">
        <p className="mb-8 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">
          FPCT Ararat City Church · Member portal
        </p>
        <MemberSelfProfile />
        <AccountSecurity english={english} />
        <div className="mt-6 flex flex-wrap gap-5 border-t border-[#edf0ea] pt-5">
          <Link href="/member" className="text-sm font-semibold text-[#315b46] hover:underline">← Member dashboard</Link>
          <Link href="/member/prayer" className="text-sm font-semibold text-[#315b46] hover:underline">Submit or review your prayer requests →</Link>
          {await hasPermission(session.user.id, "notifications", ["read_own"]) && <Link href="/member/notifications" className="text-sm font-semibold text-[#315b46] hover:underline">View notifications →</Link>}
        </div>
      </div>
    </main>
  );
}
