"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { MemberRecord } from "../application/types";
import { useAdminLanguage } from "@/app/admin/AdminLanguage";

type Props = { initial?: MemberRecord; mode: "create" | "edit"; canInviteAccount?: boolean; canManagePrivateFields?: boolean };

const inputClass = "mt-2 w-full border border-[var(--fpct-member-form-input-border)] bg-white px-3.5 py-3 text-sm text-[var(--fpct-member-form-input-text)] outline-none focus:border-[var(--fpct-member-form-focus)]";
const labelClass = "block text-xs font-semibold uppercase tracking-[.12em] text-[var(--fpct-member-form-label)]";

export function MemberForm({ initial, mode, canInviteAccount = false, canManagePrivateFields = false }: Props) {
  const router = useRouter();
  const { t } = useAdminLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setSuccess("");
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim() || null;
    const payload = {
      firstName: value("firstName"), middleName: value("middleName"), lastName: value("lastName"),
      preferredName: value("preferredName"), email: value("email"), phoneNumber: value("phoneNumber"),
      alternatePhone: value("alternatePhone"), dateOfBirth: value("dateOfBirth"), gender: value("gender"),
      maritalStatus: value("maritalStatus"), addressLine: value("addressLine"), ward: value("ward"),
      district: value("district"), region: value("region"), preferredLocale: value("preferredLocale"),
      membershipStatus: value("membershipStatus"), membershipDate: value("membershipDate"),
      baptismStatus: value("baptismStatus"), baptismDate: value("baptismDate"),
      ministryInterests: (value("ministryInterests") ?? "").split(",").map((item) => item.trim()).filter(Boolean),
      ...(canManagePrivateFields ? {
        emergencyContactName: value("emergencyContactName"), emergencyContactPhone: value("emergencyContactPhone"),
        notes: value("notes"),
      } : {}),
    };
    try {
      const response = await fetch(mode === "create" ? "/api/members" : "/api/members/" + initial?.id, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? result.errors?.join(" ") ?? t("Imeshindikana kuhifadhi taarifa za mshirika.", "Unable to save this member."));
      if (mode === "create") {
        let invitationPending = false;
        if (payload.email && payload.membershipStatus === "active" && canInviteAccount) {
          try {
            const invitation = await fetch("/api/members/" + result.member.id + "/invite", { method: "POST" });
            if (!invitation.ok) invitationPending = true;
          } catch { invitationPending = true; }
        }
        router.push("/admin/members/" + result.member.id + (invitationPending ? "?invitation=pending" : ""));
      } else {
        setSuccess(t("Taarifa za mshirika zimehifadhiwa.", "Member record saved."));
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Imeshindikana kuhifadhi taarifa za mshirika.","Unable to save this member."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-9">
      <section>
        <div className="mb-5 border-b border-[var(--fpct-member-form-divider)] pb-3">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-member-form-accent)]">{t("01 / Taarifa binafsi","01 / Personal details")}</p>
          <h2 className="mt-1 font-serif text-2xl text-[var(--fpct-member-form-heading)]">{t("Huyu ni mshirika gani?", "Who is this member?")}</h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>{t("Jina la kwanza *", "First name *")}<input name="firstName" required maxLength={80} defaultValue={initial?.first_name ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Jina la kati", "Middle name")}<input name="middleName" maxLength={80} defaultValue={initial?.middle_name ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Jina la ukoo *", "Last name *")}<input name="lastName" required maxLength={80} defaultValue={initial?.last_name ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Jina analopendelea", "Preferred name")}<input name="preferredName" maxLength={80} defaultValue={initial?.preferred_name ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Tarehe ya kuzaliwa", "Date of birth")}<input name="dateOfBirth" type="date" defaultValue={initial?.date_of_birth?.slice(0,10) ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Jinsia", "Gender")}<select name="gender" defaultValue={initial?.gender ?? ""} className={inputClass}><option value="">{t("Haijatajwa", "Not specified")}</option><option value="female">{t("Mwanamke", "Female")}</option><option value="male">{t("Mwanaume", "Male")}</option><option value="other">{t("Nyingine", "Other")}</option><option value="undisclosed">{t("Sipendi kusema", "Prefer not to say")}</option></select></label>
          <label className={labelClass}>{t("Hali ya ndoa", "Marital status")}<select name="maritalStatus" defaultValue={initial?.marital_status ?? ""} className={inputClass}><option value="">{t("Haijatajwa","Not specified")}</option><option value="single">{t("Hajaoa/Hajaolewa", "Single")}</option><option value="married">{t("Ameoa/Ameolewa", "Married")}</option><option value="widowed">{t("Mjane", "Widowed")}</option><option value="divorced">{t("Talaka", "Divorced")}</option><option value="undisclosed">{t("Sipendi kusema","Prefer not to say")}</option></select></label>
        </div>
      </section>

      <section>
        <div className="mb-5 border-b border-[var(--fpct-member-form-divider)] pb-3">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-member-form-accent)]">{t("02 / Mawasiliano na mahali", "02 / Contact and location")}</p>
          <h2 className="mt-1 font-serif text-2xl text-[var(--fpct-member-form-heading)]">{t("Kanisa linawezaje kuwasiliana naye?", "How can the church reach them?")}</h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>{t("Barua pepe", "Email address")}<input name="email" type="email" maxLength={254} defaultValue={initial?.email ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Nambari ya simu", "Phone number")}<input name="phoneNumber" type="tel" maxLength={32} defaultValue={initial?.phone_number ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Simu mbadala", "Alternative phone")}<input name="alternatePhone" type="tel" maxLength={32} defaultValue={initial?.alternate_phone ?? ""} className={inputClass}/></label>
          <label className={labelClass + " sm:col-span-2 lg:col-span-3"}>{t("Mtaa / nyumba / anuani ya posta", "Street / house / postal address")}<input name="addressLine" maxLength={180} defaultValue={initial?.address_line ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Kata", "Ward")}<input name="ward" maxLength={80} defaultValue={initial?.ward ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Wilaya", "District")}<input name="district" maxLength={80} defaultValue={initial?.district ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Mkoa", "Region")}<input name="region" maxLength={80} defaultValue={initial?.region ?? "Singida"} className={inputClass}/></label>
          <label className={labelClass}>{t("Lugha anayopendelea", "Preferred language")}<select name="preferredLocale" defaultValue={initial?.preferred_locale ?? "sw"} className={inputClass}><option value="sw">{t("Kiswahili","Swahili")}</option><option value="en">{t("Kiingereza","English")}</option></select></label>
        </div>
      </section>

      <section>
        <div className="mb-5 border-b border-[var(--fpct-member-form-divider)] pb-3">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-member-form-accent)]">{t("03 / Maisha ya kanisa", "03 / Church life")}</p>
          <h2 className="mt-1 font-serif text-2xl text-[var(--fpct-member-form-heading)]">{t("Ushirika na uanafunzi", "Membership and discipleship")}</h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>{t("Hali ya ushirika", "Membership status")}<select name="membershipStatus" defaultValue={initial?.membership_status ?? "active"} className={inputClass}><option value="active">{t("Hai", "Active")}</option><option value="inactive">{t("Sio hai", "Inactive")}</option><option value="transferred">{t("Amehamia", "Transferred")}</option><option value="deceased">{t("Amefariki", "Deceased")}</option></select></label>
          <label className={labelClass}>{t("Tarehe ya kujiunga", "Membership date")}<input name="membershipDate" type="date" defaultValue={initial?.membership_date?.slice(0,10) ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Hali ya ubatizo", "Baptism status")}<select name="baptismStatus" defaultValue={initial?.baptism_status ?? "unknown"} className={inputClass}><option value="unknown">{t("Haijarekodiwa", "Not recorded")}</option><option value="not_baptized">{t("Bado hajabatizwa", "Not yet baptized")}</option><option value="baptized">{t("Amebatizwa", "Baptized")}</option></select></label>
          <label className={labelClass}>{t("Tarehe ya ubatizo", "Baptism date")}<input name="baptismDate" type="date" defaultValue={initial?.baptism_date?.slice(0,10) ?? ""} className={inputClass}/></label>
          <label className={labelClass + " sm:col-span-2"}>{t("Huduma anazopenda", "Ministry interests")} <span className="normal-case tracking-normal font-normal">{t("(tenganisha kwa koma)", "(comma separated)")}</span><input name="ministryInterests" maxLength={500} defaultValue={initial?.ministry_interests?.join(", ") ?? ""} placeholder={t("Ibada, vijana, uinjilisti", "Worship, youth, outreach")} className={inputClass}/></label>
        </div>
      </section>

      {canManagePrivateFields && <section>
        <div className="mb-5 border-b border-[var(--fpct-member-form-divider)] pb-3">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-member-form-accent)]">{t("04 / Uangalizi na ulinzi", "04 / Care and safeguarding")}</p>
          <h2 className="mt-1 font-serif text-2xl text-[var(--fpct-member-form-heading)]">{t("Mtu wa kuwasiliana naye wakati wa dharura", "Emergency contact")}</h2>
          <p className="mt-2 text-xs leading-5 text-[var(--fpct-member-form-private-help)]">{t("Wafanyakazi wa kanisa walioidhinishwa pekee ndio wanaoweza kuona taarifa hizi na maelezo ya ndani.", "Only authorized church staff can access these details and internal notes.")}</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className={labelClass}>{t("Jina la mtu wa mawasiliano", "Contact person")}<input name="emergencyContactName" maxLength={120} defaultValue={initial?.emergency_contact_name ?? ""} className={inputClass}/></label>
          <label className={labelClass}>{t("Simu ya mawasiliano", "Contact phone")}<input name="emergencyContactPhone" maxLength={32} defaultValue={initial?.emergency_contact_phone ?? ""} className={inputClass}/></label>
          <label className={labelClass + " sm:col-span-2"}>{t("Maelezo ya siri ya wafanyakazi", "Restricted staff notes")}<textarea name="notes" maxLength={2000} rows={4} defaultValue={initial?.notes ?? ""} className={inputClass + " resize-y"}/></label>
        </div>
      </section>}

      {error && <p role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {success && <p role="status" className="border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</p>}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--fpct-member-form-divider)] pt-6">
        <p className="max-w-md text-xs leading-5 text-[var(--fpct-member-form-guidance)]">{t("Rekodi za washirika zina taarifa binafsi. Kusanya taarifa ambazo kanisa linahitaji kweli na uzitunze kwa usahihi.", "Member records contain personal information. Collect only details the church genuinely needs and keep them accurate.")}</p>
        <button disabled={saving} className="bg-[var(--fpct-member-form-action)] px-7 py-3.5 text-sm font-semibold text-white hover:bg-[var(--fpct-member-form-action-hover)] disabled:opacity-50">
          {saving ? t("Inahifadhi...", "Saving...") : mode === "create" ? t("Sajili mshirika", "Register member") : t("Hifadhi mabadiliko", "Save changes")}
        </button>
      </div>
    </form>
  );
}
