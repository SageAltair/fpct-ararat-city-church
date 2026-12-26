import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { recordMemberAudit } from "@/modules/members/infrastructure/audit";
import { countMembers, listMembers } from "@/modules/members/infrastructure/repository";
import AdminText from "../AdminText";
import AdminRoleText from "../AdminRoleText";
import AdminDate from "../AdminDate";
import AdminSearchInput from "../AdminSearchInput";

type Props = { searchParams: Promise<{ q?: string; status?: string; page?: string }> };

const statusLabel: Record<string, {sw:string;en:string}> = {
  active: {sw:"Hai",en:"Active"}, inactive: {sw:"Sio hai",en:"Inactive"}, transferred: {sw:"Amehamia",en:"Transferred"}, deceased: {sw:"Amefariki",en:"Deceased"},
};

export default async function MembersPage({ searchParams }: Props) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "members", ["read"]))) redirect("/admin");
  const canCreate = await hasPermission(session.user.id, "members", ["create"]);
  const canExport = await hasPermission(session.user.id, "members", ["export"]);
  const params = await searchParams;
  const query = params.q ?? "";
  const status = ["all", "active", "inactive", "transferred", "deceased"].includes(params.status ?? "all") ? params.status ?? "all" : "all";
  const pageSize = 50;
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const currentPage = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
  let members: Awaited<ReturnType<typeof listMembers>> = [];
  let totalMembers = 0;
  let displayPage = currentPage;
  let unavailable = false;
  try {
    totalMembers = await countMembers(query, status);
    const totalPagesForQuery = Math.max(1, Math.ceil(totalMembers / pageSize));
    displayPage = Math.min(currentPage, totalPagesForQuery);
    members = await listMembers(query, status, pageSize, (displayPage - 1) * pageSize);
    await recordMemberAudit(null, session.user.id, "member.directory_viewed", null, { records_returned: members.length, total_records: totalMembers, page: displayPage, search_applied: Boolean(query.trim()), status_filter: status });
  } catch { unavailable = true; }
  const totalPages = Math.max(1, Math.ceil(totalMembers / pageSize));
  const firstRecord = totalMembers === 0 ? 0 : (displayPage - 1) * pageSize + 1;
  const lastRecord = Math.min(displayPage * pageSize, totalMembers);
  const activeCount = members.filter((m) => m.membership_status === "active").length;
  const pageHref = (page: number) => "/admin/members?" + new URLSearchParams({ ...(query ? { q: query } : {}), ...(status !== "all" ? { status } : {}), page: String(page) }).toString();

  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <Link href="/admin" className="text-xs text-[#7b847c] hover:text-[#173d30]">← <AdminText sw="Eneo la kazi la kanisa" en="Church workspace"/></Link>
            <p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[#a18450]"><AdminText sw="Watu na malezi ya kichungaji" en="People and pastoral care"/></p>
            <h1 className="mt-2 font-serif text-5xl tracking-tight text-[#203b30]"><AdminText sw="Washirika" en="Members"/></h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#6c766e]"><AdminText sw="Rekodi salama na iliyopangwa ya watu wanaounda FPCT Ararat City Church." en="A secure, organized record of the people who make up FPCT Ararat City Church."/></p>
          </div>
           <div className="flex flex-wrap gap-2">{canCreate && <Link href="/admin/members/import" className="border border-[#d9ded6] bg-white px-4 py-3.5 text-sm font-semibold text-[#315b46]"><AdminText sw="Ingiza CSV" en="Import CSV"/></Link>}{canExport && <Link href="/api/members/export" className="border border-[#d9ded6] bg-white px-4 py-3.5 text-sm font-semibold text-[#315b46]"><AdminText sw="Hamisha CSV" en="Export CSV"/></Link>}{canCreate && <Link href="/admin/members/new" className="bg-[#173d30] px-5 py-3.5 text-sm font-semibold text-white"><AdminText sw="Sajili mshirika" en="Register a member"/></Link>}</div>
        </div>

        <div className="mt-9 grid gap-px border border-[#e1e3dc] bg-[#e1e3dc] sm:grid-cols-3">
          <div className="bg-white p-5"><p className="text-[10px] uppercase tracking-[.16em] text-[#858d83]"><AdminText sw="Jumla ya rekodi zinazolingana" en="Total matching records"/></p><p className="mt-2 font-serif text-3xl">{totalMembers}</p></div>
          <div className="bg-white p-5"><p className="text-[10px] uppercase tracking-[.16em] text-[#858d83]"><AdminText sw="Walio hai kwenye ukurasa huu" en="Active on this page"/></p><p className="mt-2 font-serif text-3xl">{activeCount}</p></div>
          <div className="bg-white p-5"><p className="text-[10px] uppercase tracking-[.16em] text-[#858d83]"><AdminText sw="Ruhusa yako" en="Your access"/></p><p className="mt-2 text-sm font-semibold"><AdminRoleText role={session.user.role ?? "member"}/></p></div>
        </div>

        <form className="mt-8 flex flex-col gap-3 border border-[#e1e3dc] bg-white p-4 sm:flex-row">
          <AdminSearchInput name="q" defaultValue={query} sw="Tafuta jina, nambari ya mshirika, simu au barua pepe" en="Search name, member number, phone or email" className="min-w-0 flex-1 border border-[#e1e3dc] px-4 py-3 text-sm outline-none focus:border-[#315b46]"/>
          <select name="status" defaultValue={status} className="border border-[#e1e3dc] bg-white px-4 py-3 text-sm"><option value="all"><AdminText sw="Hali zote" en="All statuses"/></option>{Object.entries(statusLabel).map(([value,label]) => <option key={value} value={value}><AdminText sw={label.sw} en={label.en}/></option>)}</select>
          <button className="bg-[#edf0e9] px-6 py-3 text-sm font-semibold text-[#274333] hover:bg-[#e2e8df]"><AdminText sw="Tafuta" en="Search"/></button>
        </form>

        {unavailable ? (
          <div className="mt-6 border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
            <AdminText sw="Hifadhidata ya washirika bado haijawa tayari. Tekeleza uhamishaji wa hifadhidata ya kanisa na uhakikishe muunganisho kabla ya kusajili au kuona rekodi." en="The member database is not ready yet. Apply the church database migrations and verify the runtime database connection before registering or viewing records."/>
          </div>
        ) : (
          <div className="mt-6 overflow-hidden border border-[#e1e3dc] bg-white">
            <div className="flex items-center justify-between border-b border-[#e8eae4] px-5 py-4"><p className="text-xs font-bold uppercase tracking-[.15em] text-[#657168]"><AdminText sw="Orodha ya washirika" en="Member directory"/></p><span className="text-xs text-[#8b938b]">{firstRecord}–{lastRecord} / {totalMembers}</span></div>
            {members.length === 0 ? <div className="px-5 py-16 text-center"><p className="font-serif text-2xl text-[#294333]"><AdminText sw="Hakuna washirika waliopatikana" en="No members found"/></p><p className="mt-2 text-sm text-[#778078]"><AdminText sw="Jaribu utafutaji mwingine au sajili mshirika wa kwanza." en="Try another search or register the first member."/></p></div> : (
              <>
              <div className="sm:hidden divide-y divide-[#edf0ea]">
                {members.map((member) => <article key={member.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><Link href={"/admin/members/" + member.id} className="font-semibold text-[#244432] hover:underline">{member.first_name} {member.middle_name ? member.middle_name + " " : ""}{member.last_name}</Link><p className="mt-1 break-all text-xs text-[#929990]">{member.email ?? <AdminText sw="Hakuna barua pepe iliyorekodiwa" en="No email recorded"/>}</p></div>
                    <span className="shrink-0 border border-[#dce5dc] bg-[#f2f6f1] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#41634a]">{statusLabel[member.membership_status] ? <AdminText sw={statusLabel[member.membership_status].sw} en={statusLabel[member.membership_status].en}/> : member.membership_status}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div><dt className="text-[#899188]"><AdminText sw="Nambari ya mshirika" en="Member number"/></dt><dd className="mt-1 break-all font-mono text-[#667168]">{member.member_number}</dd></div>
                    <div><dt className="text-[#899188]"><AdminText sw="Simu" en="Phone"/></dt><dd className="mt-1 text-[#667168]">{member.phone_number ?? "—"}</dd></div>
                    <div><dt className="text-[#899188]"><AdminText sw="Alijiunga" en="Joined"/></dt><dd className="mt-1 text-[#667168]">{member.membership_date ? <AdminDate value={member.membership_date} format="date"/> : "—"}</dd></div>
                  </dl>
                  <Link href={"/admin/members/" + member.id} className="inline-flex min-h-10 items-center text-xs font-semibold text-[#315b46] hover:underline"><AdminText sw="Tazama wasifu" en="View profile"/></Link>
                </article>)}
              </div>
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-[#f8f8f4] text-[10px] uppercase tracking-[.13em] text-[#7b847c]"><tr><th className="px-5 py-4"><AdminText sw="Mshirika" en="Member"/></th><th className="px-5 py-4"><AdminText sw="Nambari ya mshirika" en="Member number"/></th><th className="px-5 py-4"><AdminText sw="Mawasiliano" en="Contact"/></th><th className="px-5 py-4"><AdminText sw="Hali" en="Status"/></th><th className="px-5 py-4"><AdminText sw="Alijiunga" en="Joined"/></th><th className="px-5 py-4"></th></tr></thead>
                  <tbody>{members.map((member) => <tr key={member.id} className="border-t border-[#edf0ea] hover:bg-[#fbfcf9]">
                    <td className="px-5 py-4"><Link href={"/admin/members/" + member.id} className="font-semibold text-[#244432] hover:underline">{member.first_name} {member.middle_name ? member.middle_name + " " : ""}{member.last_name}</Link><p className="mt-1 text-xs text-[#929990]">{member.email ?? <AdminText sw="Hakuna barua pepe iliyorekodiwa" en="No email recorded"/>}</p></td>
                    <td className="px-5 py-4 font-mono text-xs text-[#667168]">{member.member_number}</td>
                    <td className="px-5 py-4 text-xs text-[#667168]">{member.phone_number ?? "—"}</td>
                    <td className="px-5 py-4"><span className="inline-flex border border-[#dce5dc] bg-[#f2f6f1] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#41634a]">{statusLabel[member.membership_status] ? <AdminText sw={statusLabel[member.membership_status].sw} en={statusLabel[member.membership_status].en}/> : member.membership_status}</span></td>
                    <td className="px-5 py-4 text-xs text-[#667168]">{member.membership_date ? <AdminDate value={member.membership_date} format="date"/> : "—"}</td>
                    <td className="px-5 py-4"><Link href={"/admin/members/" + member.id} className="text-xs font-semibold text-[#315b46] hover:underline"><AdminText sw="Tazama wasifu →" en="View profile →"/></Link></td>
                  </tr>)}</tbody>
                </table>
              </div>
              </>
            )}
            {totalMembers > pageSize && (
              <nav aria-label="Member directory pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8eae4] px-5 py-4">
                <p className="text-xs text-[#7b847c]"><AdminText sw="Ukurasa" en="Page"/> {displayPage} / {totalPages}</p>
                <div className="flex gap-2">
                  {displayPage > 1 && <Link href={pageHref(displayPage - 1)} className="border border-[#dfe4dc] px-4 py-2 text-xs font-semibold text-[#315b46] hover:bg-[#f6f8f4]"><AdminText sw="Iliyotangulia" en="Previous"/></Link>}
                  {displayPage < totalPages && <Link href={pageHref(displayPage + 1)} className="bg-[#173d30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#285541]"><AdminText sw="Inayofuata" en="Next"/></Link>}
                </div>
              </nav>
            )}
          </div>
        )}
        <p className="mt-5 text-[11px] leading-5 text-[#899188]"><AdminText sw="Taarifa binafsi zimewekewa ruhusa kulingana na jukumu. Usajili, masasisho na uwekaji kumbukumbu wa washirika hurekodiwa kwenye kumbukumbu ya ukaguzi." en="Personal information is restricted by role. All member registration, updates and archiving actions are recorded in the audit log."/></p>
      </div>
    </main>
  );
}
