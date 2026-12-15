"use client";
import {useAdminLanguage} from "../AdminLanguage";
export default function ReportActions() {
  const {t}=useAdminLanguage();
  return <div className="wm-report-actions"><button type="button" onClick={() => window.print()}>{t("Chapisha ripoti","Print report")}</button></div>;
}
