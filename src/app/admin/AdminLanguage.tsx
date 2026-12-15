"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

import {adminMessagesSw} from "./AdminMessages";

export type AdminLanguage = "sw" | "en";
type LanguageContextValue = { language: AdminLanguage; setLanguage: (language: AdminLanguage) => void; t: (sw: string, en?: string) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);
const KEY = "fpct-admin-language";
const EVENT = "fpct-admin-language-change";
function snapshot(): AdminLanguage { return window.localStorage.getItem(KEY) === "en" ? "en" : "sw"; }
function serverSnapshot(): AdminLanguage { return "sw"; }
function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(EVENT, callback); window.removeEventListener("storage", callback); };
}
export function AdminLanguageProvider({ children }: { children: React.ReactNode }) {
  const language = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => {
  document.documentElement.lang = language === "sw" ? "sw-TZ" : "en-TZ";
  const messageFor = (field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
    const sw = language === "sw";
    if (field.validity.valueMissing) return sw ? "Tafadhali jaza sehemu hii." : "Please fill out this field.";
    if (field.validity.typeMismatch && field instanceof HTMLInputElement && field.type === "email") return sw ? "Weka anwani sahihi ya barua pepe." : "Please enter a valid email address.";
    if (field.validity.typeMismatch && field instanceof HTMLInputElement && field.type === "url") return sw ? "Weka kiungo sahihi cha tovuti." : "Please enter a valid URL.";
    if (field.validity.typeMismatch) return sw ? "Weka thamani sahihi." : "Please enter a valid value.";
    if (field.validity.tooShort) return sw ? "Tafadhali weka angalau herufi " + (field as HTMLInputElement | HTMLTextAreaElement).minLength + "." : "Please use at least " + (field as HTMLInputElement | HTMLTextAreaElement).minLength + " characters.";
    if (field.validity.tooLong) return sw ? "Tafadhali tumia herufi zisizozidi " + (field as HTMLInputElement | HTMLTextAreaElement).maxLength + "." : "Please use no more than " + (field as HTMLInputElement | HTMLTextAreaElement).maxLength + " characters.";
    if (field.validity.rangeUnderflow) return sw ? "Thamani haiwezi kuwa chini ya " + (field as HTMLInputElement).min + "." : "Value must be " + (field as HTMLInputElement).min + " or greater.";
    if (field.validity.rangeOverflow) return sw ? "Thamani haiwezi kuzidi " + (field as HTMLInputElement).max + "." : "Value must be " + (field as HTMLInputElement).max + " or less.";
    if (field.validity.stepMismatch) return sw ? "Weka thamani inayokubalika." : "Please enter a valid increment.";
    if (field.validity.patternMismatch) return sw ? "Fuata muundo unaohitajika." : "Please match the required format.";
    return sw ? "Tafadhali kagua taarifa uliyoingiza." : "Please check the information you entered.";
  };
  const onInvalid = (event: Event) => { const field = event.target; if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.setCustomValidity(messageFor(field)); };
  const clearValidity = (event: Event) => { const field = event.target; if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.setCustomValidity(""); };
  document.addEventListener("invalid", onInvalid, true); document.addEventListener("input", clearValidity, true); document.addEventListener("change", clearValidity, true);
  return () => { document.removeEventListener("invalid", onInvalid, true); document.removeEventListener("input", clearValidity, true); document.removeEventListener("change", clearValidity, true); };
}, [language]);
  const setLanguage = useCallback((next: AdminLanguage) => {
    window.localStorage.setItem(KEY, next);
    document.documentElement.lang = next === "sw" ? "sw-TZ" : "en-TZ";
    window.dispatchEvent(new Event(EVENT));
  }, []);
  const t = useCallback((sw: string, en?: string) => language === "sw" ? (en === undefined ? adminMessagesSw[sw] ?? sw : sw) : en ?? sw, [language]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useAdminLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useAdminLanguage must be used inside AdminLanguageProvider");
  return context;
}
