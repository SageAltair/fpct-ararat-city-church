"use client";
import { useAdminLanguage } from "./AdminLanguage";

type Props = { value: string | Date; format?: "date" | "datetime" | "time" };

export default function AdminDate({ value, format = "date" }: Props) {
  const { language } = useAdminLanguage();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return <>—</>;
  const locale = language === "sw" ? "sw-TZ" : "en-TZ";
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "Africa/Dar_es_Salaam",
    ...(format === "datetime" ? { dateStyle: "medium", timeStyle: "short" } :
      format === "time" ? { timeStyle: "short" } : { dateStyle: "medium" }),
  };
  return <>{new Intl.DateTimeFormat(locale, options).format(date)}</>;
}
