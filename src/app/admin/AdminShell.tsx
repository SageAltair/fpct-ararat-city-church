"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BookOpen, CalendarDays, ChartNoAxesCombined, ChevronDown, Church, CircleDollarSign, ExternalLink, HeartHandshake, LayoutDashboard, LogOut, Menu, Search, Settings, Users } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import ThemeToggle from "../ThemeToggle";
import { AdminLanguageProvider, useAdminLanguage } from "./AdminLanguage";

type NavItem = { label: string; href: string };
type NavGroup = { label: string; items: NavItem[] };
type Props = { children: React.ReactNode; userName: string; role: string; groups: NavGroup[] };

const groupIcons: Record<string, React.ElementType> = { People: Users, Gatherings: CalendarDays, Care: HeartHandshake, Publish: BookOpen, Money: CircleDollarSign, Reports: ChartNoAxesCombined, Settings: Settings };
const navSw: Record<string, string> = { Dashboard: "Dashibodi", Today: "Leo", People: "Watu", Members: "Washirika", Visitors: "Wageni", Ministries: "Huduma", Gatherings: "Mikutano", Attendance: "Mahudhurio", Care: "Malezi", "Pastoral care": "Malezi ya kichungaji", "Member requests": "Maombi ya washirika", Publish: "Machapisho", "Publishing studio": "Studio ya machapisho", Communication: "Mawasiliano", Money: "Fedha", Finance: "Usimamizi wa fedha", Reports: "Ripoti", "Reports & analytics": "Ripoti na takwimu", "Engagement analytics": "Takwimu za tovuti", Settings: "Mipangilio", "Church settings": "Mipangilio ya kanisa", Automations: "Uendeshaji otomatiki", Workspace: "Eneo la kazi" };
const navEn: Record<string, string> = { Dashboard: "Dashboard", Today: "Today", People: "People", Members: "Members", Visitors: "Visitors", Ministries: "Ministries", Gatherings: "Gatherings", Attendance: "Attendance", Care: "Care", "Pastoral care": "Pastoral care", "Member requests": "Member requests", Publish: "Publish", "Publishing studio": "Publishing studio", Communication: "Communication", Money: "Money", Finance: "Finance", Reports: "Reports", "Reports & analytics": "Reports & analytics", "Engagement analytics": "Website engagement", Settings: "Settings", "Church settings": "Church settings", Automations: "Automations", Workspace: "Workspace" };
const roleSw: Record<string, string> = { super_admin: "Msimamizi mkuu", church_admin: "Msimamizi wa kanisa", pastor: "Mchungaji", ministry_leader: "Kiongozi wa huduma", finance_officer: "Afisa fedha", media_editor: "Mhariri wa maudhui", member: "Mshirika" };
const roleEn: Record<string, string> = { super_admin: "Super administrator", church_admin: "Church administrator", pastor: "Pastor", ministry_leader: "Ministry leader", finance_officer: "Finance officer", media_editor: "Media editor", member: "Member" };

function AdminShellContent({ children, userName, role, groups }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { language, setLanguage, t } = useAdminLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const translate = (label: string) => (language === "sw" ? navSw[label] : navEn[label]) ?? label;
  const activeGroup = groups.find(group => group.items.some(item => pathname === item.href || pathname.startsWith(item.href + "/")))?.label ?? null;
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const filtered = useMemo(() => groups.map(group => ({ ...group, items: group.items.filter(item => (item.label + " " + (navSw[item.label] ?? "")).toLowerCase().includes(query.toLowerCase())) })).filter(group => group.items.length), [groups, query]);
  const rawPage = pathname === "/admin" ? "Dashboard" : groups.flatMap(group => group.items).find(item => item.href === pathname)?.label ?? pathname.split("/").filter(Boolean).at(-1)?.replace(/-/g, " ").replace(/\b\w/g, char => char.toUpperCase()) ?? "Workspace";
  const pageName = translate(rawPage);
  const normalizedRole = role.toLowerCase().trim().replace(/[ -]+/g, "_");
  const roleLabel = (language === "sw" ? roleSw[normalizedRole] : roleEn[normalizedRole]) ?? role.replace(/_/g, " ");
  async function handleSignOut() { await authClient.signOut(); router.push("/login"); router.refresh(); }

  return <div className="wm-admin">
    {mobileOpen && <button className="wm-overlay" aria-label={t("Funga menyu", "Close navigation")} onClick={() => setMobileOpen(false)} />}
    <aside className={mobileOpen ? "wm-sidebar is-open" : "wm-sidebar"}>
      <Link href="/" className="wm-brand" onClick={() => setMobileOpen(false)}><Image src="/assets/brand/fpct-logo.jpg" alt="FPCT" width={40} height={40}/><span><strong>FPCT ARARAT</strong><small>CITY CHURCH · SINGIDA</small></span></Link>
      <div className="wm-side-label">{t("USIMAMIZI WA KANISA", "CHURCH WORKSPACE")}</div>
      <nav className="wm-nav" aria-label={t("Urambazaji wa mfumo", "Workspace navigation")}>
        <Link href="/admin" onClick={() => setMobileOpen(false)} className={pathname === "/admin" ? "wm-nav-link active" : "wm-nav-link"}><span className="wm-nav-icon"><LayoutDashboard size={17}/></span><span>{t("Leo", "Today")}</span></Link>
        {filtered.map(group => {
          const Icon = groupIcons[group.label] ?? Church;
          const expanded = query.length > 0 || (expandedGroup === null ? activeGroup === group.label : expandedGroup === group.label);
          return <section className="wm-nav-group" key={group.label}>
            <button type="button" className={activeGroup === group.label ? "wm-nav-group-toggle active" : "wm-nav-group-toggle"} aria-expanded={expanded} onClick={() => setExpandedGroup(current => (current === null ? activeGroup : current) === group.label ? "__closed__" : group.label)}><span className="wm-nav-icon"><Icon size={17}/></span><span>{translate(group.label)}</span><ChevronDown className={expanded ? "wm-chevron expanded" : "wm-chevron"} size={14}/></button>
            {expanded && <div className="wm-nav-submenu">{group.items.map(item => <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={pathname === item.href || pathname.startsWith(item.href + "/") ? "wm-nav-link active" : "wm-nav-link"}>{translate(item.label)}</Link>)}</div>}
          </section>;
        })}
        {query && filtered.length === 0 && <p className="wm-no-results">{t("Hakuna ukurasa uliopatikana.", "No matching pages.")}</p>}
      </nav>
      <div className="wm-sidebar-bottom"><div className="wm-user"><span className="wm-avatar">{(userName || "U").slice(0, 1).toUpperCase()}</span><span className="wm-user-copy"><strong>{userName}</strong><small>{roleLabel}</small></span><button type="button" onClick={handleSignOut} className="wm-signout" title={t("Toka", "Sign out")} aria-label={t("Toka", "Sign out")}><LogOut size={16}/></button></div></div>
    </aside>
    <div className="wm-main"><header className="wm-topbar"><div className="wm-topbar-left"><button className="wm-mobile-toggle" onClick={() => setMobileOpen(true)} aria-label={t("Fungua menyu", "Open navigation")}><Menu size={19}/></button><div className="wm-breadcrumb"><span>{t("Eneo la kazi", "Workspace")}</span><b>/</b><strong>{pageName}</strong></div></div><div className="wm-topbar-actions"><label className="wm-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder={t("Tafuta ukurasa...", "Find a page...")} aria-label={t("Tafuta ukurasa", "Find a page")}/></label><div className="wm-language-switch" role="group" aria-label={t("Chagua lugha", "Choose language")}><button type="button" onClick={() => setLanguage("sw")} className={language === "sw" ? "active" : ""} aria-pressed={language === "sw"}>SW</button><button type="button" onClick={() => setLanguage("en")} className={language === "en" ? "active" : ""} aria-pressed={language === "en"}>EN</button></div><ThemeToggle language={language}/><Link href="/" className="wm-public-link">{t("Tovuti ya kanisa", "Public website")} <ExternalLink size={13}/></Link></div></header><div className="wm-content">{children}</div></div>
  </div>;
}

export default function AdminShell(props: Props) {
  return <AdminLanguageProvider><AdminShellContent {...props}/></AdminLanguageProvider>;
}
