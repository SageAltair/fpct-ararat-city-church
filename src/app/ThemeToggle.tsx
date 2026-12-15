"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export default function ThemeToggle({ compact = false, language = "en" }: { compact?: boolean; language?: "sw" | "en" }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  return <button type="button" className={compact ? "fpct-theme-toggle fpct-theme-toggle-compact" : "fpct-theme-toggle"} onClick={toggleTheme} aria-label={language === "sw" ? (dark ? "Badili kwenda mwanga" : "Badili kwenda giza") : (dark ? "Switch to light mode" : "Switch to dark mode")} aria-pressed={dark} title={language === "sw" ? (dark ? "Mwanga" : "Giza") : (dark ? "Light mode" : "Dark mode")}>
    {dark ? <Sun size={16} strokeWidth={1.8} aria-hidden="true"/> : <Moon size={16} strokeWidth={1.8} aria-hidden="true"/>}
    {!compact && <span>{language === "sw" ? (dark ? "Mwanga" : "Giza") : (dark ? "Light mode" : "Dark mode")}</span>}
  </button>;
}
