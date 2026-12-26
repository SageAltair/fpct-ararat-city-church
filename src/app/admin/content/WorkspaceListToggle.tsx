"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, List } from "lucide-react";
import { useAdminLanguage } from "../AdminLanguage";

export default function WorkspaceListToggle({ children, count, labelSw, labelEn }: {
  children: ReactNode; count: number; labelSw: string; labelEn: string;
}) {
  const { t } = useAdminLanguage();
  const [open, setOpen] = useState(false);
  return (
    <section className="workspace-list-toggle">
      <button type="button" className="workspace-list-trigger" onClick={() => setOpen(value => !value)} aria-expanded={open}>
        <span className="workspace-list-trigger-icon"><List size={16} /></span>
        <span className="workspace-list-trigger-copy">
          <strong>{open ? t("Ficha orodha", "Hide list") : t(labelSw, labelEn)}</strong>
          <small>{count.toLocaleString()} {t("rekodi", "records")}</small>
        </span>
        {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {open && <div className="workspace-list-content">{children}</div>}
    </section>
  );
}
