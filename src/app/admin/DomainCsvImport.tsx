"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLanguage } from "@/app/admin/AdminLanguage";
import { parseCsv } from "@/lib/csv-parser";

type Result = {
  validRows: number;
  invalidRows: number;
  errors: { row: number; message?: string; errors?: string[] }[];
  committed?: boolean;
  error?: string;
  memberNumbers?: string[];
};

const aliases: Record<string, string> = {
  first_name: "firstName", middle_name: "middleName", last_name: "lastName",
  preferred_name: "preferredName", phone_number: "phoneNumber", alternate_phone: "alternatePhone",
  date_of_birth: "dateOfBirth", marital_status: "maritalStatus", address_line: "addressLine",
  preferred_locale: "preferredLocale", membership_status: "membershipStatus",
  membership_date: "membershipDate", baptism_status: "baptismStatus",
  baptism_date: "baptismDate", ministry_interests: "ministryInterests",
  visit_date: "visitDate", first_visit: "firstVisit",
  consent_to_contact: "consentToContact", ministry_type: "ministryType",
  meeting_schedule: "meetingSchedule", member_number: "memberNumber",
  start_date: "startDate", assignment_role: "role", record_type: "recordType",
  event_type: "eventType", starts_at: "startsAt", ends_at: "endsAt",
  registration_required: "registrationRequired", content_type: "contentType",
  sermon_date: "sermonDate", title_sw: "titleSw", audio_url: "audioUrl", video_url: "videoUrl",
};

export default function DomainCsvImport({ endpoint, template }: { endpoint: string; template: string }) {
  const { language, t } = useAdminLanguage();
  const sw = language === "sw";
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [file, setFile] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(selected?: File) {
    setRows([]); setFile(""); setResult(null); setError("");
    if (!selected) return;
    if (selected.size > 5 * 1024 * 1024) {
      setError(t("Faili lisizidi MB 5.", "CSV must be 5 MB or smaller."));
      return;
    }
    try {
      const parsed = parseCsv((await selected.text()).replace(/^\uFEFF/, ""));
      if (parsed.length < 2 || parsed.length > 501) {
        throw new Error(t("CSV iwe na rekodi 1 hadi 500 pamoja na kichwa.", "CSV must contain 1 to 500 data rows plus a header."));
      }
      const headers = parsed[0].map(value => aliases[value.trim().toLowerCase()] ?? value.trim());
      if (headers.some(key => !key)) throw new Error(t("Kichwa cha safu hakiwezi kuwa tupu.", "CSV headers cannot be blank."));
      if (new Set(headers).size !== headers.length) throw new Error(t("Kuna vichwa vya safu vinavyojirudia.", "CSV contains duplicate column headers."));
      const malformed = parsed.slice(1).findIndex(line => line.length !== headers.length);
      if (malformed !== -1) throw new Error(t("Safu " + (malformed + 2) + " ina idadi tofauti ya sehemu kuliko kichwa.", "CSV row " + (malformed + 2) + " has a different number of columns than the header."));

      const isMember = endpoint.includes("/members/");
      const isAssignment = endpoint.includes("/assignments/import");
      const isVisitor = endpoint.includes("/visitors");
      const isMinistry = endpoint.includes("/ministries");
      const allowed = isMember
        ? ["firstName","middleName","lastName","preferredName","email","phoneNumber","alternatePhone","dateOfBirth","gender","maritalStatus","addressLine","ward","district","region","preferredLocale","membershipStatus","membershipDate","baptismStatus","baptismDate","ministryInterests"]
        : isAssignment
          ? ["memberNumber","email","role","startDate","notes"]
          : isVisitor
            ? ["firstName","lastName","phoneNumber","email","visitDate","firstVisit","source","preferredLocale","consentToContact","notes"]
            : isMinistry
              ? ["name","description","ministryType","meetingSchedule","status"]
              : ["recordType","title","status","eventType","startsAt","endsAt","location","description","registrationRequired","capacity","contentType","language","sermonDate","preacher","titleSw","scripture","summary","content","audioUrl","videoUrl"];
      if (headers.some(key => !allowed.includes(key))) throw new Error(t("Kuna safu isiyotumika kwenye kiolezo hiki.", "CSV contains a column not supported by this import template."));
      const required = isMember ? ["firstName","lastName"] : isAssignment ? [] : isVisitor ? ["firstName","lastName"] : isMinistry ? ["name"] : ["recordType","title"];
      if (isAssignment && !headers.includes("memberNumber") && !headers.includes("email")) throw new Error(t("Weka member_number au email.", "Include member_number or email."));
      if (required.some(key => !headers.includes(key))) throw new Error(t("Vichwa vya safu vinavyohitajika havipo. Pakua kiolezo sahihi.", "Required columns are missing. Download the correct template."));
      const mapped = parsed.slice(1).map(line => {
        const item: Record<string, unknown> = {};
        headers.forEach((key, index) => {
          const value = line[index]?.trim() ?? "";
          if (!value) return;
          item[key] = key === "ministryInterests" ? value.split(/[;|]/).map(x => x.trim()).filter(Boolean) : value;
        });
        return item;
      });
      setRows(mapped); setFile(selected.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Imeshindikana kusoma CSV.", "Could not read CSV."));
    }
  }

  async function run(commit: boolean) {
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, commit }),
      });
      const data = await response.json() as Result;
      if (response.status === 409 && !Array.isArray(data.errors)) throw new Error(data.error ?? t("Data changed during import. Validate the file again.", "Data changed during import. Validate the file again."));
      if (!response.ok && response.status !== 422 && response.status !== 409) throw new Error(data.error ?? t("Uingizaji umeshindikana.", "Import failed."));
      const errors = (data.errors ?? []).map(item => ({
        row: item.row,
        message: item.message ?? item.errors?.join(" ") ?? data.error ?? "Invalid row.",
      }));
      setResult({ ...data, errors });
      if (data.committed) router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Uingizaji umeshindikana.", "Import failed."));
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-7 space-y-5">
    <section className="border border-[var(--fpct-public-border)] bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-serif text-2xl">{sw ? "1. Chagua faili ya CSV" : "1. Choose a CSV file"}</h2><p className="mt-1 text-xs text-[var(--fpct-visitor-muted-faint)]">{sw ? "CSV, kiwango cha juu MB 5, rekodi 500" : "CSV, max 5 MB, 500 rows"}</p></div>
        <a href={template} download className="text-xs font-semibold text-[var(--fpct-soft-text)] underline">{sw ? "Pakua kiolezo" : "Download template"}</a>
      </div>
      <label className="mt-5 flex cursor-pointer flex-col items-center border border-dashed border-[var(--fpct-admin-import-drop-border)] bg-[var(--fpct-admin-import-drop-surface)] px-5 py-9 text-center">
        <span className="text-sm font-semibold">{file || (sw ? "Chagua faili ya CSV" : "Choose CSV file")}</span>
        <input className="sr-only" type="file" accept=".csv,text/csv" onChange={e => choose(e.target.files?.[0])}/>
      </label>
      {rows.length > 0 && <p className="mt-3 text-xs text-[var(--fpct-home-muted)]">{rows.length} {sw ? "rekodi zimesomwa" : "rows loaded"} - {sw ? "Bado hazijahifadhiwa" : "Not saved yet"}</p>}
    </section>
    {error && <p role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {rows.length > 0 && <section className="border border-[var(--fpct-public-border)] bg-white p-5 sm:p-7">
      <h2 className="font-serif text-2xl">{sw ? "2. Hakiki na hifadhi" : "2. Validate and import"}</h2>
      <p className="mt-1 text-xs text-[var(--fpct-visitor-muted-faint)]">{sw ? "Kundi lote huhifadhiwa pamoja au hakuna kinachohifadhiwa." : "The batch is all-or-nothing. No partial imports."}</p>
      <button type="button" disabled={busy} onClick={() => run(false)} className="mt-4 bg-[var(--fpct-soft-surface)] px-5 py-3 text-sm font-semibold">{busy ? "..." : sw ? "Kagua faili" : "Validate file"}</button>
      {result && !result.committed && <div className="mt-5 border-t pt-5">
        <p className="text-sm">{result.validRows} {sw ? "sahihi" : "valid"} - {result.invalidRows} {sw ? "zenye hitilafu" : "invalid"}</p>
        {result.errors.map((item, index) => <p key={index} className="mt-2 bg-red-50 p-2 text-xs text-red-800">{sw ? "Safu" : "Row"} {item.row}: {item.message}</p>)}
        {result.invalidRows === 0 && <button type="button" disabled={busy} onClick={() => run(true)} className="mt-4 bg-[var(--fpct-brand)] px-5 py-3 text-sm font-semibold text-white">{busy ? "..." : sw ? "Thibitisha na hifadhi " + result.validRows : "Confirm and import " + result.validRows}</button>}
      </div>}
      {result?.committed && <p role="status" className="mt-4 text-sm text-green-800">{sw ? "Uingizaji umekamilika." : "Import completed."}</p>}
    </section>}
    <p className="text-[11px] text-[var(--fpct-visitor-muted-secondary)]">{sw ? "Uingizaji ni wa kundi lote. Hitilafu yoyote ya hifadhidata hurudisha nyuma rekodi zote." : "Imports are atomic. Any database failure rolls back the entire batch."}</p>
  </div>;
}
