"use client";
import { useState } from "react";
import { useAdminLanguage } from "../AdminLanguage";

type Item = { quarantineFilename: string; originalFilename: string; isPublic: boolean; ageMinutes: number; referenced: boolean; eligible: boolean; recommendedAction: "restore" | "delete" };
export default function MediaRecoveryPanel() {
  const { t } = useAdminLanguage();
  const [items, setItems] = useState<Item[]>([]);
  const [inspected, setInspected] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  async function refresh(): Promise<boolean> {
    setBusy("loading"); setNotice("");
    try {
      const response = await fetch("/api/media/reconciliation", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error("load");
      setItems(Array.isArray(result.items) ? result.items : []);
      setInspected(true);
      return true;
    } catch {
      setNotice(t("Faili za karantini hazikuweza kukaguliwa.", "Quarantined files could not be inspected."));
      return false;
    } finally { setBusy(""); }
  }
  async function reconcile(item: Item) {
    const restore = item.recommendedAction === "restore";
    const prompt = restore
      ? t("Rejesha faili hili kwa sababu bado linahitajika na rekodi ya maktaba?", "Restore this file because a library record still references it?")
      : t("Futa faili hili la karantini lisilo na rekodi inayolirejelea?", "Delete this quarantined file because no library record references it?");
    if (!window.confirm(prompt)) return;
    setBusy(item.quarantineFilename); setNotice("");
    try {
      const response = await fetch("/api/media/reconciliation", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quarantineFilename: item.quarantineFilename, action: item.recommendedAction }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error("action");
      const refreshed = await refresh();
      if (!refreshed) {
        setNotice(t("Hatua imekamilika, lakini orodha haikuweza kuhuishwa. Kagua hifadhi tena kabla ya hatua nyingine.", "The action completed, but the list could not refresh. Inspect storage again before taking another action."));
        return;
      }
      setNotice(result.auditWarning ? t("Hatua imekamilika lakini kumbukumbu ya ukaguzi haikuhifadhiwa.", "The recovery action completed, but its audit record could not be saved.") : restore ? t("Faili limerejeshwa.", "File restored.") : t("Faili la karantini limefutwa.", "Quarantined file deleted."));
    } catch {
      setNotice(t("Urejeshaji umeshindwa. Sasisha orodha kabla ya kujaribu tena.", "Recovery failed. Refresh the list before trying again."));
    } finally { setBusy(""); }
  }
  return <section className="mt-8 border border-[#e1e3dc] bg-white p-5 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-widest text-[#a18450]">{t("Uadilifu wa hifadhi", "Storage integrity")}</p><h3 className="mt-1 font-serif text-2xl">{t("Urejeshaji wa faili za rasilimali", "Resource file recovery")}</h3><p className="mt-2 max-w-2xl text-xs leading-5 text-[#6c766e]">{t("Faili zinazorejelewa na rekodi hurejeshwa. Faili zisizorejelewa zinaweza kufutwa baada ya dakika 15.", "Files still referenced by a library record are restored. Unreferenced files can be removed after 15 minutes.")}</p></div><button type="button" onClick={() => void refresh()} disabled={Boolean(busy)} className="border border-[#263b30] px-4 py-2 text-xs disabled:opacity-50">{busy === "loading" ? t("Inakagua...", "Checking...") : t("Kagua faili", "Inspect files")}</button></div>
    {notice && <p role="status" className="mt-4 border border-[#dfe3dc] bg-[#f8f9f5] p-3 text-xs">{notice}</p>}
    {items.length > 0 && <div className="mt-4 divide-y divide-[#e8eae4] border-y border-[#e1e3dc]">{items.map((item) => <div key={item.quarantineFilename} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-all text-xs font-semibold">{item.originalFilename}</p><p className="mt-1 text-[10px] text-[#6c766e]">{item.isPublic ? t("Faili ya umma", "Public file") : t("Faili la faragha", "Private file")} · {item.ageMinutes} {t("dakika", "minutes")}</p><p className="mt-1 text-[10px] text-[#899188]">{item.referenced ? t("Rekodi ya maktaba bado inalirejelea.", "A library record still references it.") : t("Hakuna rekodi ya maktaba inayolirejelea.", "No library record references it.")}</p></div><button type="button" disabled={!item.eligible || Boolean(busy)} onClick={() => void reconcile(item)} className="border border-[#263b30] px-3 py-2 text-xs disabled:opacity-40">{busy === item.quarantineFilename ? t("Inatekeleza...", "Working...") : item.recommendedAction === "restore" ? t("Rejesha faili", "Restore file") : t("Futa faili", "Delete file")}</button></div>)}</div>}
    {items.length === 0 && inspected && <p className="mt-4 text-xs text-[#899188]">{t("Hakuna faili za rasilimali zilizowekwa karantini.", "No quarantined resource files were found.")}</p>}
    {items.length === 0 && !inspected && <p className="mt-4 text-xs text-[#899188]">{t("Bofya kagua ili kutafuta faili zilizowekwa karantini.", "Inspect storage to look for quarantined files.")}</p>}
  </section>;
}
