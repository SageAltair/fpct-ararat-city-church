import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { recordMemberAudit } from "@/modules/members/infrastructure/audit";
import { getMember, getMemberPortalRole, getMemberPortalStatus } from "@/modules/members/infrastructure/repository";
import { MemberForm } from "@/modules/members/presentation/MemberForm";
import { LinkMemberAccountButton } from "@/modules/members/presentation/LinkMemberAccountButton";
import { InviteMemberAccountButton } from "@/modules/members/presentation/InviteMemberAccountButton";
import { getMemberAttendanceHistory } from "@/modules/attendance/infrastructure/repository";
import MemberRoleManager from "@/modules/members/presentation/MemberRoleManager";
import AdminText from "@/app/admin/AdminText";
import AdminDate from "@/app/admin/AdminDate";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ invitation?: string }> };

function memberProfileValue(label: string, value: unknown) {
  if (value === null || value === undefined || value === "") return <AdminText sw="Haijarekodiwa" en="Not recorded" />;
  if (label === "Date of birth" || label === "Membership date") return <AdminDate value={String(value)} format="date" />;
  const values: Record<string, Record<string, [string, string]>> = {
    Gender: { female: ["Mwanamke", "Female"], male: ["Mwanaume", "Male"], other: ["Nyingine", "Other"], undisclosed: ["Haijatajwa", "Not disclosed"] },
    "Marital status": { single: ["Hajaoa/Hajaolewa", "Single"], married: ["Ameoa/Ameolewa", "Married"], widowed: ["Mjane", "Widowed"], divorced: ["Talaka", "Divorced"], undisclosed: ["Haijatajwa", "Not disclosed"] },
    Baptism: { unknown: ["Haijarekodiwa", "Not recorded"], not_baptized: ["Bado hajabatizwa", "Not yet baptized"], baptized: ["Amebatizwa", "Baptized"] },
  };
  const translated = values[label]?.[String(value)];
  return translated ? <AdminText sw={translated[0]} en={translated[1]} /> : String(value);
}

export default async function MemberProfilePage({ params, searchParams }: Props) {
  const query = await searchParams;
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "members", ["read"]))) redirect("/admin");
  const { id } = await params;
  let member = null;
  try {
    const privateAccess = ["super_admin", "church_admin", "pastor"].includes(session.user.role ?? "");
    member = await getMember(id, privateAccess);
  } catch {
    notFound();
  }
  if (!member) notFound();

  await recordMemberAudit(null, session.user.id, "member.profile_viewed", id, { included_private_notes: ["super_admin", "church_admin", "pastor"].includes(session.user.role ?? ""), source: "admin_profile_page" });

  const [linkedRole,portalStatus] = await Promise.all([
    member.auth_user_id && session.user.role === "super_admin" ? getMemberPortalRole(id) : Promise.resolve("member"),
    getMemberPortalStatus(id),
  ]);
  const canEdit = await hasPermission(session.user.id, "members", ["update"]);
  const canReadAttendance = await hasPermission(session.user.id, "attendance", ["read"]);
  const attendanceHistory = canReadAttendance ? await getMemberAttendanceHistory(id) : [];

  return (
    <main className="min-h-screen bg-[var(--fpct-member-page)] px-5 py-10 text-[var(--fpct-member-text)] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/admin/members" className="text-xs text-[var(--fpct-member-back-link)] hover:text-[var(--fpct-member-brand)]">
          ← <AdminText sw="Rudi kwa washirika" en="Back to members" />
        </Link>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[var(--fpct-member-accent)]">
              <AdminText sw="Wasifu wa mshirika" en="Member profile" /> · {member.member_number}
            </p>
            <h1 className="mt-2 font-serif text-5xl tracking-tight text-[var(--fpct-member-heading)]">
              {member.first_name} {member.middle_name ? member.middle_name + " " : ""}{member.last_name}
            </h1>
            <p className="mt-3 text-sm text-[var(--fpct-member-muted)]">
              {member.email ?? <AdminText sw="Hakuna barua pepe iliyorekodiwa" en="No email recorded" />}
              {member.phone_number ? " · " + member.phone_number : ""}
            </p>
          </div>
          <span className="border border-[var(--fpct-member-status-border)] bg-[var(--fpct-member-status-surface)] px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--fpct-member-status-text)]">
            {({ active: <AdminText sw="Hai" en="Active" />, inactive: <AdminText sw="Sio hai" en="Inactive" />, transferred: <AdminText sw="Amehamia" en="Transferred" />, deceased: <AdminText sw="Amefariki" en="Deceased" /> } as Record<string, React.ReactNode>)[member.membership_status] || member.membership_status}
          </span>
        </div>

        {query.invitation === "pending" && (
          <p role="status" className="mt-6 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AdminText sw="Rekodi imehifadhiwa, lakini mwaliko wa kuweka nenosiri haukutumwa. Hakiki barua pepe na mipangilio ya huduma ya barua, kisha jaribu tena hapa chini." en="The member record was saved, but the password setup invitation was not sent. Check the email address and email delivery settings, then retry below." />
          </p>
        )}

        {portalStatus && <section className="mt-6 border border-[var(--fpct-member-border)] bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[var(--fpct-member-portal-label)]"><AdminText sw="HALI YA AKAUNTI YA MTANDAONI" en="MEMBER PORTAL STATUS"/></p>
          <p className="mt-2 text-sm font-semibold text-[var(--fpct-member-portal-status-text)]">{!portalStatus.linked
            ? portalStatus.latestInvitationAction === "member.portal_invitation_orphaned"
              ? <AdminText sw="Inahitaji ukaguzi wa msimamizi mkuu" en="Needs super administrator review"/>
              : <AdminText sw="Hakuna akaunti iliyounganishwa" en="No portal account linked"/>
            : !portalStatus.accountExists
              ? <AdminText sw="Rekodi imeunganishwa na akaunti isiyopatikana; inahitaji ukaguzi" en="Linked account is missing; review required"/>
              : member.membership_status !== "active"
              ? <AdminText sw="Ufikiaji umesimamishwa: ushirika si hai" en="Access suspended: membership is not active"/>
              : portalStatus.emailVerified
                ? <AdminText sw="Akaunti imethibitishwa na iko tayari" en="Account verified and ready"/>
                : portalStatus.latestInvitationAction === "member.portal_invitation_failed"
                  ? <AdminText sw="Barua pepe ya mwaliko haikutumwa; tuma kiungo kipya hapa chini" en="Invitation email failed; resend a setup link below"/>
                : portalStatus.latestInvitationAction === "member.portal_invitation_sent"
                  ? <AdminText sw="Mwaliko umetumwa; unasubiri mshirika amalize kuweka nenosiri" en="Invitation sent; awaiting password setup"/>
                  : <AdminText sw="Akaunti imeunganishwa; usanidi wa nenosiri unasubiri" en="Account linked; password setup pending"/>}</p>
        </section>}

        {!member.auth_user_id && member.membership_status === "active" && ["super_admin", "church_admin"].includes(session.user.role ?? "") && (
          <div className="mt-6 border border-[var(--fpct-member-border)] bg-white p-5">
            <p className="text-xs leading-5 text-[var(--fpct-member-profile-help)]">
              <AdminText sw="Mshirika anaweza kujisajili mwenyewe kupitia /register kwa kutumia barua pepe hii. Baada ya kuthibitisha barua pepe, anaweza kuunganisha rekodi yake bila msaada wa msimamizi. Njia za kuunganisha au kutuma mwaliko hapa zinabaki kama msaada wa ofisi." en="Members can register themselves using this email, or the church office can create their portal access here. Office-created accounts receive a password setup email." />
            </p>
            <LinkMemberAccountButton memberId={member.id} />
            <InviteMemberAccountButton memberId={member.id} />
          </div>
        )}

        {!member.auth_user_id && member.membership_status !== "active" && (
          <p className="mt-6 border border-[var(--fpct-member-notice-border)] bg-[var(--fpct-member-notice-surface)] p-4 text-xs leading-5 text-[var(--fpct-member-notice-text)]">
            <AdminText sw="Ufikiaji wa akaunti ya mshirika unapatikana kwa washirika walio hai pekee." en="Member portal access is available to active members only." />
          </p>
        )}

        {member.auth_user_id && (
          <>
            <p className="mt-5 text-xs text-[var(--fpct-member-profile-muted)]">
              <AdminText sw="Akaunti ya mshirika imeunganishwa." en="A member account is linked." />
            </p>
            {member.membership_status !== "active" && (
              <p role="status" className="mt-3 border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
                <AdminText sw="Ufikiaji wa portal umesimamishwa kwa sababu ushirika si hai. Jukumu la juu limeondolewa. Kurejesha hali ya ushirika hakutarejesha ruhusa za zamani moja kwa moja; msimamizi mkuu lazima akague na kupanga jukumu upya." en="Portal access is suspended because this membership is not active. Any elevated role has been removed. Reactivating membership will not automatically restore previous permissions; a super administrator must review and reassign a role." />
              </p>
            )}
            {member.membership_status === "active" && ["super_admin", "church_admin"].includes(session.user.role ?? "") && (
              <div className="mt-4 border border-[var(--fpct-member-border)] bg-white p-5">
                <InviteMemberAccountButton memberId={member.id} linked />
              </div>
            )}
          </>
        )}

        {member.auth_user_id && member.membership_status === "active" && session.user.role === "super_admin" && <MemberRoleManager memberId={member.id} currentRole={linkedRole} />}

        {canEdit ? (
          <div className="mt-9 border border-[var(--fpct-member-border)] bg-white p-5 sm:p-8">
            <MemberForm mode="edit" initial={member} canManagePrivateFields={["super_admin", "church_admin", "pastor"].includes(session.user.role ?? "")} />
          </div>
        ) : (
          <div className="mt-9 grid gap-px border border-[var(--fpct-member-border)] bg-[var(--fpct-member-border)] sm:grid-cols-2">
            {[
              ["Member number", member.member_number], ["Preferred name", member.preferred_name], ["Date of birth", member.date_of_birth],
              ["Gender", member.gender], ["Marital status", member.marital_status], ["Phone", member.phone_number], ["Email", member.email],
              ["Address", member.address_line], ["Ward / District", [member.ward, member.district].filter(Boolean).join(" / ")],
              ["Region", member.region], ["Membership date", member.membership_date], ["Baptism", member.baptism_status],
              ["Ministry interests", member.ministry_interests?.join(", ")],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white p-5">
                <p className="text-[10px] uppercase tracking-[.14em] text-[var(--fpct-member-label-muted)]">
                  <AdminText sw={({ "Member number": "Nambari ya mshirika", "Preferred name": "Jina analopendelea", "Date of birth": "Tarehe ya kuzaliwa", Gender: "Jinsia", Phone: "Simu", Email: "Barua pepe", Address: "Anuani", "Ward / District": "Kata / Wilaya", Region: "Mkoa", "Membership date": "Tarehe ya kujiunga", Baptism: "Ubatizo", "Ministry interests": "Huduma anazopenda" } as Record<string, string>)[String(label)] || String(label)} en={String(label)} />
                </p>
                <p className="mt-2 text-sm text-[var(--fpct-member-heading-deep)]">{memberProfileValue(String(label), value)}</p>
              </div>
            ))}
          </div>
        )}

        {canReadAttendance && (
          <section className="mt-9 overflow-hidden border border-[var(--fpct-member-border)] bg-white">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--fpct-member-divider-soft)] px-5 py-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[var(--fpct-member-accent)]">
                  <AdminText sw="Rekodi ya ushiriki" en="Participation record" />
                </p>
                <h2 className="mt-1 font-serif text-2xl text-[var(--fpct-member-heading)]">
                  <AdminText sw="Historia ya mahudhurio" en="Attendance history" />
                </h2>
              </div>
              <p className="text-xs text-[var(--fpct-member-back-link)]"><AdminText sw="Vipindi 100 vya hivi karibuni" en="Latest 100 sessions" /></p>
            </div>
            {attendanceHistory.length === 0 ? (
              <p className="px-5 py-10 text-sm text-[var(--fpct-member-empty)]">
                <AdminText sw="Bado hakuna mahudhurio yaliyorekodiwa kwa mshirika huyu." en="No attendance has been recorded for this member yet." />
              </p>
            ) : (
              <>
              <div className="divide-y divide-[var(--fpct-member-divider)] sm:hidden">
                {attendanceHistory.map((row) => (
                  <article key={row.id} className="space-y-2 p-4">
                    <p className="font-semibold text-[var(--fpct-member-text)]">{row.title}</p>
                    <p className="text-xs text-[var(--fpct-member-muted)]">{row.venue}</p>
                    <dl className="grid grid-cols-2 gap-3 text-xs">
                      <div><dt className="text-[var(--fpct-member-label-secondary)]"><AdminText sw="Tarehe" en="Date"/></dt><dd className="mt-1 text-[var(--fpct-member-copy)]">{row.session_date}</dd></div>
                      <div><dt className="text-[var(--fpct-member-label-secondary)]"><AdminText sw="Kipindi" en="Session"/></dt><dd className="mt-1 break-all font-mono text-[var(--fpct-member-copy)]">{row.session_number}</dd></div>
                      <div className="col-span-2"><dt className="text-[var(--fpct-member-label-secondary)]"><AdminText sw="Uthibitisho wa mahudhurio" en="Check-in"/></dt><dd className="mt-1 text-[var(--fpct-member-copy)]"><AdminDate value={row.checked_in_at} format="time" /></dd></div>
                    </dl>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-[var(--fpct-member-table-head)] text-[10px] uppercase tracking-[.13em] text-[var(--fpct-member-back-link)]">
                    <tr>
                      <th className="px-5 py-4"><AdminText sw="Ibada / tukio" en="Service / event" /></th>
                      <th className="px-5 py-4"><AdminText sw="Tarehe" en="Date" /></th>
                      <th className="px-5 py-4"><AdminText sw="Kipindi" en="Session" /></th>
                      <th className="px-5 py-4"><AdminText sw="Uthibitisho wa mahudhurio" en="Check-in" /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceHistory.map((row) => (
                      <tr key={row.id} className="border-t border-[var(--fpct-member-divider)]">
                        <td className="px-5 py-4 font-semibold">{row.title}<span className="mt-1 block text-[10px] font-normal text-[var(--fpct-member-back-link)]">{row.venue}</span></td>
                        <td className="px-5 py-4 text-xs">{row.session_date}</td>
                        <td className="px-5 py-4 font-mono text-xs text-[var(--fpct-member-copy)]">{row.session_number}</td>
                        <td className="px-5 py-4 text-xs text-[var(--fpct-member-copy)]"><AdminDate value={row.checked_in_at} format="time" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
