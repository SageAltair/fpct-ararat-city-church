import fs from "node:fs";
import assert from "node:assert/strict";

const cases = [
  ["member directory", "src/app/admin/members/page.tsx"],
  ["visitor directory", "src/app/admin/visitors/page.tsx"],
  ["attendance directory", "src/app/admin/attendance/page.tsx"],
  ["attendance register", "src/app/admin/attendance/[id]/page.tsx"],
  ["event registration roster", "src/app/admin/content/events/[id]/RegistrationRoster.tsx"],
  ["event waitlist", "src/app/admin/content/events/[id]/WaitlistManager.tsx"],
  ["audit history", "src/app/admin/audit/page.tsx"],
  ["finance giving ledger", "src/app/admin/finance/FinanceWorkspace.tsx"],
  ["church reports", "src/app/admin/reports/page.tsx"],
  ["monthly report recipients", "src/app/admin/reports/MonthlyRecipients.tsx"],
  ["attendance report ranking", "src/app/admin/attendance/reports/page.tsx"],
  ["member profile attendance history", "src/app/admin/members/[id]/page.tsx"],
];

for (const [label, path] of cases) {
  const source = fs.readFileSync(path, "utf8");
  assert.match(source, /sm:hidden/, label + ": mobile card/list presentation must be present");
  assert.match(source, /hidden[^"]*sm:block/, label + ": desktop table/presentation must be retained");
}

const dashboard = fs.readFileSync("src/app/admin/DashboardClient.tsx", "utf8");
const dashboardCss = fs.readFileSync("src/app/fpct-design-overrides.css", "utf8");
assert.match(dashboard, /className="today-compact-list"/, "dashboard recent members must use the compact responsive list");
assert.match(dashboardCss, /\.today-compact-list\{display:grid/, "dashboard compact list must use responsive grid layout");
assert.match(dashboardCss, /\.today-compact-list>a,\.today-compact-list>div\{display:flex/, "dashboard compact list rows must preserve readable flexible alignment");

const studio = fs.readFileSync("src/app/admin/content/ContentWorkspace.tsx", "utf8");
assert.match(studio, /grid gap-3 md:grid-cols-2/, "publication cards must remain responsive");
assert.match(studio, /grid gap-3 sm:grid-cols-2 lg:grid-cols-3/, "resource cards must remain responsive");
assert.match(studio, /sermons as SermonRow\[\]/, "publication card collection must remain data-driven");
assert.match(studio, /media as MediaRow\[\]/, "resource card collection must remain data-driven");

const adminError = fs.readFileSync("src/app/admin/error.tsx", "utf8");
const adminLoading = fs.readFileSync("src/app/admin/loading.tsx", "utf8");
assert.match(adminError, /role="alert"/, "admin error boundary must announce failure accessibly");
assert.match(adminLoading, /aria-busy="true"/, "admin loading boundary must expose busy state");

console.log("PASS: " + cases.length + " admin mobile views retain their desktop counterpart and mobile card/list treatment");
console.log("PASS: dashboard recent members retain compact responsive list presentation");
console.log("PASS: publishing studio publication/resource grids remain responsive");
console.log("PASS: admin loading/error boundaries retain accessible status semantics");
console.log("ADMIN_RESPONSIVE_VIEWS_PASS");
