"use client";

import { FormEvent, useEffect, useState } from "react";

type Profile = {
  member_number: string; first_name: string; last_name: string; preferred_name: string | null;
  phone_number: string | null; address_line: string | null; ward: string | null;
  district: string | null; region: string; preferred_locale: "sw" | "en";
  membership_status: string; membership_date: string | null; baptism_status: string;
  ministry_interests: string[]; email_communications_consent: boolean; email_consent_at: string | null;
};

export function MemberSelfProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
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
    setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/members/me", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferred_name: form.get("preferred_name"),
          phone_number: form.get("phone_number"),
          address_line: form.get("address_line"),
          ward: form.get("ward"), district: form.get("district"),
          region: form.get("region"), preferred_locale: form.get("preferred_locale"),
          email_communications_consent: form.get("email_communications_consent") === "on",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Profile update failed.");
      setProfile({ ...profile, ...data.member });
      setMessage("Your contact details have been updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Profile update failed.");
    } finally { setSaving(false); }
  }
  if (loading) return <p className="text-sm text-[#748075]">Loading your member record…</p>;
  if (!profile) return <p role="alert" className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{message || "No linked member record was found."}</p>;
  const field = "mt-2 w-full border border-[#dfe3dc] px-3.5 py-3 text-sm outline-none focus:border-[#315b46]";
  const label = "block text-xs font-semibold uppercase tracking-[.12em] text-[#68736b]";
  return (
    <div className="space-y-7">
      <div className="border-b border-[#e4e7df] pb-5">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">Your member record · {profile.member_number}</p>
        <h1 className="mt-2 font-serif text-4xl text-[#203b30]">{profile.preferred_name || profile.first_name} {profile.last_name}</h1>
        <p className="mt-2 text-sm text-[#748075]">Membership: {profile.membership_status} · Baptism: {profile.baptism_status}</p>
      </div>
      <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
        <label className={label}>Preferred name<input name="preferred_name" defaultValue={profile.preferred_name ?? ""} className={field}/></label>
        <label className={label}>Phone number<input name="phone_number" defaultValue={profile.phone_number ?? ""} className={field}/></label>
        <label className={label + " sm:col-span-2"}>Address<input name="address_line" defaultValue={profile.address_line ?? ""} className={field}/></label>
        <label className={label}>Ward<input name="ward" defaultValue={profile.ward ?? ""} className={field}/></label>
        <label className={label}>District<input name="district" defaultValue={profile.district ?? ""} className={field}/></label>
        <label className={label}>Region<input name="region" defaultValue={profile.region ?? "Singida"} className={field}/></label>
        <label className={label}>Preferred language<select name="preferred_locale" defaultValue={profile.preferred_locale} className={field}><option value="sw">Kiswahili</option><option value="en">English</option></select></label>
        <label className="sm:col-span-2 flex items-start gap-3 border border-[#e1e5dc] bg-white p-4 text-sm normal-case tracking-normal"><input type="checkbox" name="email_communications_consent" defaultChecked={profile.email_communications_consent} className="mt-1"/><span><strong className="block text-[#344b3a]">Receive church email updates</strong><span className="mt-1 block text-xs leading-5 text-[#748075]">I agree to receive church announcements and ministry updates by email. I can withdraw this permission at any time.</span></span></label>
        <div className="sm:col-span-2"><button disabled={saving} className="bg-[#173d30] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Update my details"}</button>{message && <p role="status" className="mt-3 text-xs text-[#536b58]">{message}</p>}</div>
      </form>
      <div className="border-t border-[#e4e7df] pt-5"><p className="text-[10px] uppercase tracking-[.16em] text-[#899188]">Ministry interests</p><p className="mt-2 text-sm text-[#344b3a]">{profile.ministry_interests?.join(", ") || "Not recorded"}</p></div>
      <p className="text-xs leading-5 text-[#899188]">For corrections to your legal name, date of birth, baptism record or membership status, contact the church office. Those fields are maintained by authorized church staff.</p>
    </div>
  );
}
