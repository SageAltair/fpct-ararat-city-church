"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Profile = {
  member_number: string; first_name: string; last_name: string; preferred_name: string | null;
  email: string | null; phone_number: string | null; address_line: string | null;
  ward: string | null; district: string | null; region: string; preferred_locale: "sw" | "en";
  membership_status: string; membership_date: string | null; baptism_status: string;
  ministry_interests: string[]; email_communications_consent: boolean; email_consent_at: string | null;
};

export function MemberSelfProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  useEffect(() => {
    fetch("/api/members/me").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load profile.");
      setProfile(data.member);
    }).catch((error) => setMessage(error.message)).finally(() => setLoading(false));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const form = new FormData(event.currentTarget);
    setSaving(true); setMessage(""); setMessageError(false);
    const consentChanged = (form.get("email_communications_consent") === "on") !== profile.email_communications_consent;
    try {
      const response = await fetch("/api/members/me", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferred_name: form.get("preferred_name"), email: form.get("email"),
          phone_number: form.get("phone_number"), address_line: form.get("address_line"),
          ward: form.get("ward"), district: form.get("district"), region: form.get("region"),
          preferred_locale: form.get("preferred_locale"),
          ...(consentChanged ? { email_communications_consent: form.get("email_communications_consent") === "on" } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        const errors: Record<string, string> = {
          "Enter a valid contact email address.": english ? "Enter a valid contact email address." : "Weka barua pepe sahihi.",
          "Enter a valid phone number.": english ? "Enter a valid phone number." : "Weka namba sahihi ya simu.",
          "This contact email is already associated with another member record.": english ? "This email is already linked to another member." : "Barua pepe hii tayari imeunganishwa na mshirika mwingine.",
        };
        throw new Error(errors[data.error] ?? (english ? "Profile update failed. Please try again." : "Imeshindikana kusasisha taarifa. Jaribu tena."));
      }
      setProfile({ ...profile, ...data.member });
      setMessageError(false);
      setMessage(english ? "Your contact details have been updated." : "Taarifa zako za mawasiliano zimesasishwa.");
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : (english ? "Profile update failed." : "Imeshindikana kusasisha taarifa."));
    } finally { setSaving(false); }
  }

  if (loading) return <p className="text-sm text-[var(--fpct-member-self-muted)]">Inapakia taarifa zako… / Loading your profile…</p>;
  if (!profile) return <p role="alert" className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{message || "No linked member record was found."}</p>;

  const english = profile.preferred_locale === "en";
  const field = "mt-2 w-full border border-[var(--fpct-member-self-input-border)] bg-white px-3.5 py-3 text-sm outline-none focus:border-[var(--fpct-member-self-link)]";
  const label = "block text-xs font-semibold uppercase tracking-[.12em] text-[var(--fpct-member-self-label)]";
  const copy = english ? {
    record: "Your member record", membership: "Membership", baptism: "Baptism",
    preferred: "Preferred name", email: "Contact email", phone: "Phone number",
    address: "Street / physical address", ward: "Ward", district: "District",
    region: "Region", language: "Preferred language", consentTitle: "Receive church email updates",
    consentBody: "I agree to receive church announcements and ministry updates by email. I can withdraw this permission at any time.",
    save: "Update my details", saving: "Saving…", interests: "Ministry interests",
    none: "Not recorded", protected: "For corrections to your legal name, date of birth, baptism record or membership status, contact the church office. Those fields are maintained by authorized church staff.",
    contactNote: "This is your church contact email. It does not change the email you use to sign in.",
  } : {
    record: "Taarifa za ushirika", membership: "Ushirika", baptism: "Ubatizo",
    preferred: "Jina unalopendelea", email: "Barua pepe ya mawasiliano", phone: "Namba ya simu",
    address: "Anwani ya makazi", ward: "Kata", district: "Wilaya",
    region: "Mkoa", language: "Lugha unayopendelea", consentTitle: "Pokea taarifa za kanisa kwa barua pepe",
    consentBody: "Nakubali kupokea matangazo ya kanisa na taarifa za huduma kwa barua pepe. Ninaweza kuondoa ruhusa hii wakati wowote.",
    save: "Sasisha taarifa zangu", saving: "Inahifadhi…", interests: "Huduma ninazozipenda",
    none: "Haijawekwa", protected: "Kwa marekebisho ya majina rasmi, tarehe ya kuzaliwa, kumbukumbu za ubatizo au hali ya ushirika, wasiliana na ofisi ya kanisa. Taarifa hizo husimamiwa na viongozi walioidhinishwa.",
    contactNote: "Hii ni barua pepe ya mawasiliano ya kanisa. Haibadilishi barua pepe unayotumia kuingia kwenye akaunti.",
  };

  return (
    <div className="space-y-7">
      <div className="border-b border-[var(--fpct-member-self-divider)] pb-5">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-member-self-accent)]">{copy.record} · {profile.member_number}</p>
        <h1 className="mt-2 font-serif text-4xl text-[var(--fpct-member-self-heading)]">{profile.preferred_name || profile.first_name} {profile.last_name}</h1>
        <p className="mt-2 text-sm text-[var(--fpct-member-self-muted)]">{copy.membership}: {profile.membership_status} · {copy.baptism}: {profile.baptism_status}</p>
      </div>
      <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
        <label className={label}>{copy.preferred}<input name="preferred_name" maxLength={80} defaultValue={profile.preferred_name ?? ""} className={field} autoComplete="nickname"/></label>
        <label className={label}>{copy.email}<input name="email" type="email" maxLength={254} defaultValue={profile.email ?? ""} className={field} autoComplete="email"/><span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-[var(--fpct-member-self-secondary)]">{copy.contactNote}</span></label>
        <label className={label}>{copy.phone}<input name="phone_number" type="tel" maxLength={32} defaultValue={profile.phone_number ?? ""} className={field} autoComplete="tel"/></label>
        <label className={label + " sm:col-span-2"}>{copy.address}<input name="address_line" maxLength={180} defaultValue={profile.address_line ?? ""} className={field} autoComplete="street-address"/></label>
        <label className={label}>{copy.ward}<input name="ward" maxLength={80} defaultValue={profile.ward ?? ""} className={field}/></label>
        <label className={label}>{copy.district}<input name="district" maxLength={80} defaultValue={profile.district ?? ""} className={field}/></label>
        <label className={label}>{copy.region}<input name="region" maxLength={80} defaultValue={profile.region ?? "Singida"} className={field} autoComplete="address-level1"/></label>
        <label className={label}>{copy.language}<select name="preferred_locale" defaultValue={profile.preferred_locale} className={field}><option value="sw">Kiswahili</option><option value="en">English</option></select></label>
        <label className="sm:col-span-2 flex items-start gap-3 border border-[var(--fpct-member-self-consent-border)] bg-white p-4 text-sm normal-case tracking-normal"><input type="checkbox" name="email_communications_consent" defaultChecked={profile.email_communications_consent} className="mt-1"/><span><strong className="block text-[var(--fpct-member-self-copy-strong)]">{copy.consentTitle}</strong><span className="mt-1 block text-xs leading-5 text-[var(--fpct-member-self-muted)]">{copy.consentBody}</span></span></label>
        <div className="sm:col-span-2"><button type="submit" disabled={saving} className="bg-[var(--fpct-member-self-action)] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? copy.saving : copy.save}</button>{message && <p role={messageError ? "alert" : "status"} aria-live={messageError ? "assertive" : "polite"} className="mt-3 text-xs text-[var(--fpct-member-self-feedback)]">{message}</p>}</div>
      </form>
      <div className="border-t border-[var(--fpct-member-self-divider)] pt-5"><p className="text-[10px] uppercase tracking-[.16em] text-[var(--fpct-member-self-secondary)]">{copy.interests}</p><p className="mt-2 text-sm text-[var(--fpct-member-self-copy-strong)]">{profile.ministry_interests?.join(", ") || copy.none}</p></div>
      <div className="border-t border-[var(--fpct-member-self-divider)] pt-5">
        <p className="text-xs leading-5 text-[var(--fpct-member-self-secondary)]">{copy.protected}</p>
        <Link href="/member/requests?type=membership_correction" className="mt-3 inline-flex rounded-lg border border-[var(--fpct-member-self-link)] px-4 py-2.5 text-xs font-semibold text-[var(--fpct-member-self-link)] hover:bg-[var(--fpct-member-self-link-hover)]">
          {english ? "Request an official record correction" : "Omba marekebisho ya taarifa rasmi"}
        </Link>
        <p className="mt-2 text-[11px] leading-5 text-[var(--fpct-member-self-secondary)]">{english ? "Correction requests are private and reviewed by the pastor or super administrator. Your official record changes only after staff review." : "Maombi ya marekebisho ni ya siri na hupitiwa na mchungaji au msimamizi mkuu. Taarifa rasmi hubadilishwa baada ya mapitio ya viongozi."}</p>
      </div>
    </div>
  );
}
