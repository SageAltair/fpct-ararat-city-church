"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Notice = { id: string; title: string; body: string; notification_type: string | null; link_url: string | null; read_at: string | null; created_at: string };
type Filter = "all" | "unread" | "read";

export default function NotificationList({ initial, english, filter, page, totalPages, total, unreadTotal, canUpdate }: {
  initial: Notice[];
  english: boolean;
  filter: Filter;
  page: number;
  totalPages: number;
  total: number;
  unreadTotal: number;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [unread, setUnread] = useState(unreadTotal);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const t = english
    ? { all: "All", unread: "Unread", read: "Read", mark: "Mark as read", markAll: "Mark all as read", empty: "No notifications in this view.", updated: "All notifications marked as read.", failed: "Could not update notifications.", ministry: "Ministry update", announcement: "Announcement", event: "Event", general: "Church update", open: "Open", previous: "Previous", next: "Next" }
    : { all: "Zote", unread: "Hazijasomwa", read: "Zilizosomwa", mark: "Weka kuwa imesomwa", markAll: "Weka zote kuwa zimesomwa", empty: "Hakuna arifa katika mwonekano huu.", updated: "Arifa zote zimewekwa kuwa zimesomwa.", failed: "Imeshindikana kusasisha arifa.", ministry: "Taarifa ya huduma", announcement: "Tangazo", event: "Tukio", general: "Taarifa ya kanisa", open: "Fungua", previous: "Yaliyotangulia", next: "Yanayofuata" };
  const typeLabel = (type: string | null) => type === "ministry" ? t.ministry : type === "announcement" ? t.announcement : type === "event" ? t.event : t.general;
  const safeLink = (url: string | null) => url && url.startsWith("/") && !url.startsWith("//") ? url : null;
  const filterHref = (next: Filter) => "/member/notifications?filter=" + next + "&page=1";

  async function mark(id: string) {
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const response = await fetch("/api/notifications/" + encodeURIComponent(id), { method: "PATCH" });
      if (!response.ok) throw new Error("Update failed");
      setItems(old => filter === "unread" ? old.filter(item => item.id !== id) : old.map(item => item.id === id && !item.read_at ? { ...item, read_at: new Date().toISOString() } : item));
      setUnread(value => Math.max(0, value - 1));
      router.refresh();
    } catch {
      setMessageError(true);
      setMessage(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    if (!unread) return;
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const response = await fetch("/api/notifications", { method: "PATCH" });
      if (!response.ok) throw new Error("Update failed");
      setItems(old => filter === "unread" ? [] : old.map(item => item.read_at ? item : { ...item, read_at: new Date().toISOString() }));
      setUnread(0);
      setMessage(t.updated);
      router.refresh();
    } catch {
      setMessageError(true);
      setMessage(t.failed);
    } finally {
      setBusy(false);
    }
  }

  return <section className="mt-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={english ? "Notification filters" : "Vichujio vya arifa"}>
        {(["all", "unread", "read"] as const).map(key => <Link key={key} href={filterHref(key)} role="tab" aria-selected={filter === key} className={filter === key ? "bg-[#173d30] px-4 py-2 text-xs font-semibold text-white" : "border border-[#dfe3dc] bg-white px-4 py-2 text-xs text-[#53645a]"}>{t[key]}{key === "unread" ? " (" + unread + ")" : ""}</Link>)}
      </div>
      {canUpdate && <button type="button" disabled={!unread || busy} onClick={() => void markAll()} className="text-xs font-semibold text-[#315b46] underline underline-offset-4 disabled:opacity-40">{t.markAll}</button>}
    </div>
    {message && <p role={messageError ? "alert" : "status"} className={"mt-3 bg-white p-3 text-xs " + (messageError ? "text-[#92574c]" : "text-[#53645a]")}>{message}</p>}
    <div className="mt-5 divide-y divide-[#e1e2da] border-y border-[#e1e2da] bg-white">
      {items.map(item => {
        const href = safeLink(item.link_url);
        return <article key={item.id} className={item.read_at ? "p-5" : "border-l-2 border-[#a18450] bg-[#fcfdfb] p-5"}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><span className="text-[10px] font-semibold uppercase tracking-wider text-[#9a8050]">{typeLabel(item.notification_type)}</span>{!item.read_at && <span className="h-1.5 w-1.5 rounded-full bg-[#a18450]" />}</div>
              <h2 className="mt-2 min-w-0 font-medium text-[#263b30] [overflow-wrap:anywhere]">{item.title}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#667168]">{item.body}</p>
              <p className="mt-3 text-xs text-[#8a927f]">{new Date(item.created_at).toLocaleString(english ? "en-TZ" : "sw-TZ", { timeZone: "Africa/Dar_es_Salaam", dateStyle: "medium", timeStyle: "short" })}</p>
              {href && <Link href={href} onClick={() => { if (canUpdate && !item.read_at) void mark(item.id); }} className="mt-3 inline-block text-xs font-semibold text-[#315b46] underline underline-offset-4">{t.open}</Link>}
            </div>
            {canUpdate && !item.read_at && <button type="button" disabled={busy} onClick={() => void mark(item.id)} className="shrink-0 text-xs text-[#526b58] underline disabled:opacity-40">{t.mark}</button>}
          </div>
        </article>;
      })}
      {!items.length && <p className="p-6 text-sm text-[#667168]">{t.empty}</p>}
    </div>
    {totalPages > 1 && <nav aria-label={english ? "Notification pages" : "Kurasa za arifa"} className="mt-5 flex items-center justify-between border-t border-[#dfe4dc] pt-4">
      <span className="text-xs text-[#7b847c]">{page} / {totalPages} · {total}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link rel="prev" href={"/member/notifications?filter=" + filter + "&page=" + (page - 1)} className="border border-[#dfe4dc] bg-white px-3 py-2 text-xs font-semibold">{t.previous}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{t.previous}</span>}
        {page < totalPages ? <Link rel="next" href={"/member/notifications?filter=" + filter + "&page=" + (page + 1)} className="border border-[#dfe4dc] bg-white px-3 py-2 text-xs font-semibold">{t.next}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{t.next}</span>}
      </div>
    </nav>}
  </section>;
}
