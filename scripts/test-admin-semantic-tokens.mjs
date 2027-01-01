import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const css = readFileSync("src/app/fpct-design-overrides.css", "utf8");
const lightTokens = [
  "--fpct-admin-table-link:#52745e;",
  "--fpct-admin-quick-icon:#8c9b8e;",
  "--fpct-admin-footer-accent:#c9ad75;",
  "--fpct-admin-empty-muted:#bfcbbf;",
];
for (const token of lightTokens) assert.ok(css.includes(token), "light token preserves its original value: " + token);

const darkStart = css.indexOf("html[data-theme='dark'] {");
assert.notEqual(darkStart, -1, "dark theme token block exists");
const darkEnd = css.indexOf("}", darkStart);
const darkBlock = css.slice(darkStart, darkEnd);
for (const token of [
  "--fpct-admin-dark-border:#34463a;",
  "--fpct-admin-dark-surface:#203128;",
  "--fpct-admin-dark-accent:#d4b77e;",
  "--fpct-admin-dark-progress-track:#304037;",
  "--fpct-admin-dark-table-muted:#b5c2b8;",
  "--fpct-admin-dark-status-surface:#263f31;",
  "--fpct-admin-dark-status-text:#b9d4bd;",
  "--fpct-admin-dark-language-bg:#d0b477;",
  "--fpct-admin-dark-language-text:#17231b;",
]) assert.ok(darkBlock.includes(token), "dark token preserves its original value: " + token);

for (const [selector, declaration] of [
  ["admin table links", /\.wm-table td>a\{color:var\(--fpct-admin-table-link\);/],
  ["admin quick-link icons", /\.wm-quick-links>a>svg\{color:var\(--fpct-admin-quick-icon\)\}/],
  ["admin dashboard footer accent", /\.wm-dashboard-footer span\{padding:0 5px;color:var\(--fpct-admin-footer-accent\)\}/],
  ["admin empty state", /\.wm-no-results\{padding:12px;color:var\(--fpct-admin-empty-muted\);/],
  ["dark admin icon surfaces", /html\[data-theme=\"dark\"\] \.wm-stat-icon[^}]*var\(--fpct-admin-dark-border\)[^}]*var\(--fpct-admin-dark-surface\)[^}]*var\(--fpct-admin-dark-accent\)/],
  ["dark admin progress track", /html\[data-theme=\"dark\"\] \.wm-progress\{background:var\(--fpct-admin-dark-progress-track\)\}/],
  ["dark admin table heading", /html\[data-theme=\"dark\"\] \.wm-table th\{background:var\(--fpct-admin-dark-surface\);color:var\(--fpct-admin-dark-table-muted\)\}/],
  ["dark admin active status", /html\[data-theme=\"dark\"\] \.wm-status\.active\{background:var\(--fpct-admin-dark-status-surface\);color:var\(--fpct-admin-dark-status-text\)\}/],
  ["dark admin language selection", /html\[data-theme=\"dark\"\] \.wm-language-switch button\.active\{background:var\(--fpct-admin-dark-language-bg\);color:var\(--fpct-admin-dark-language-text\)\}/],
]) assert.match(css, declaration, selector + " uses semantic tokens");

console.log("PASS admin dashboard light/dark semantic color tokens preserve existing palette values");

const analyticsClient = readFileSync("src/app/admin/analytics/EngagementAnalyticsClient.tsx", "utf8");
const analyticsPage = readFileSync("src/app/admin/analytics/page.tsx", "utf8");
const analyticsSource = analyticsClient + "\n" + analyticsPage;
const analyticsTokens = [
  "--fpct-analytics-surface:#ffffff;",
  "--fpct-analytics-back-link:#7b847c;",
  "--fpct-analytics-muted:#788278;",
  "--fpct-analytics-border-muted:#d9ded6;",
  "--fpct-analytics-link:#315b46;",
  "--fpct-analytics-border:#e1e3dc;",
  "--fpct-analytics-brand:#173d30;",
  "--fpct-analytics-control-muted:#59665d;",
  "--fpct-analytics-label:#778078;",
  "--fpct-analytics-heading:#203b30;",
  "--fpct-analytics-subtle:#929990;",
  "--fpct-analytics-secondary:#899188;",
  "--fpct-analytics-chart:#557a61;",
  "--fpct-analytics-divider:#edf0ea;",
  "--fpct-analytics-copy:#526257;",
  "--fpct-analytics-accent:#a18450;",
  "--fpct-analytics-body:#6c766e;",
];
for (const token of analyticsTokens) assert.ok(css.includes(token), "analytics token preserves its original value: " + token);
assert.doesNotMatch(analyticsSource, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "analytics pages contain no arbitrary hexadecimal color utility classes");
assert.match(analyticsSource, /var\(--fpct-analytics-surface\)/, "analytics panels use the semantic surface token");
assert.match(analyticsSource, /var\(--fpct-analytics-chart\)/, "analytics chart uses the semantic chart token");
console.log("PASS engagement analytics light-theme semantic tokens preserve all migrated color values");


const attendanceDirectory = readFileSync("src/app/admin/attendance/page.tsx", "utf8");
const attendanceTokens = [
  "--fpct-attendance-page:#f6f6f2;",
  "--fpct-attendance-text:#263b30;",
  "--fpct-attendance-back-link:#7b847c;",
  "--fpct-attendance-body:#6c766e;",
  "--fpct-attendance-divider-strong:#e7e9e2;",
  "--fpct-attendance-border:#e1e3dc;",
  "--fpct-attendance-accent:#a18450;",
  "--fpct-attendance-brand:#173d30;",
  "--fpct-attendance-muted:#899188;",
  "--fpct-attendance-heading:#203b30;",
  "--fpct-attendance-border-muted:#d9ded6;",
  "--fpct-attendance-muted-quiet:#858d83;",
  "--fpct-attendance-copy:#667168;",
  "--fpct-attendance-muted-label:#657168;",
  "--fpct-attendance-copy-strong:#405448;",
  "--fpct-attendance-empty:#778078;",
  "--fpct-attendance-muted-tertiary:#929990;",
  "--fpct-attendance-soft:#edf0e9;",
  "--fpct-attendance-link:#315b46;",
  "--fpct-attendance-status-border:#dce5dc;",
  "--fpct-attendance-status-surface:#f2f6f1;",
  "--fpct-attendance-status-text:#41634a;",
  "--fpct-attendance-table-head:#f8f8f4;",
  "--fpct-attendance-disabled:#9aa198;",
  "--fpct-attendance-heading-strong:#244432;",
  "--fpct-attendance-copy-soft:#68736b;",
  "--fpct-attendance-border-soft:#e8eae4;",
  "--fpct-attendance-divider:#edf0ea;",
];
for (const token of attendanceTokens) assert.ok(css.includes(token), "attendance token preserves its original value: " + token);
assert.doesNotMatch(attendanceDirectory, /#[0-9a-fA-F]{3,8}/, "attendance directory contains no hexadecimal color literals");
console.log("PASS attendance directory semantic tokens preserve all 28 original color values");

const attendanceReports = readFileSync("src/app/admin/attendance/reports/page.tsx", "utf8");
assert.ok(css.includes("--fpct-attendance-chart-muted:#8a938a;"), "attendance chart muted token preserves its original value");
assert.doesNotMatch(attendanceReports, /#[0-9a-fA-F]{3,8}/, "attendance reports contain no hexadecimal color literals");
assert.ok(attendanceReports.includes("var(--fpct-attendance-link)"), "attendance report bars use semantic chart color tokens");
console.log("PASS attendance reports semantic tokens preserve original color values");

const attendanceNewPage = readFileSync("src/app/admin/attendance/new/page.tsx", "utf8");
assert.doesNotMatch(attendanceNewPage, /#[0-9a-fA-F]{3,8}/, "attendance session creation page contains no hexadecimal color literals");
assert.ok(attendanceNewPage.includes("var(--fpct-attendance-page)"), "attendance session creation uses the shared attendance page token");
assert.ok(attendanceNewPage.includes("var(--fpct-attendance-heading)"), "attendance session creation uses the shared attendance heading token");
console.log("PASS attendance session creation uses the shared semantic palette");

const attendanceImportPage = readFileSync("src/app/admin/attendance/import/page.tsx", "utf8");
assert.doesNotMatch(attendanceImportPage, /#[0-9a-fA-F]{3,8}/, "attendance CSV import selection page contains no hexadecimal color literals");
assert.ok(attendanceImportPage.includes("var(--fpct-attendance-brand)"), "attendance CSV import selection uses the shared brand token");
assert.ok(attendanceImportPage.includes("var(--fpct-attendance-page)"), "attendance CSV import selection uses the shared page token");
console.log("PASS attendance CSV import selection uses the shared semantic palette");

for (const [file, label] of [
  ["src/app/admin/attendance/[id]/page.tsx", "attendance register"],
  ["src/app/admin/attendance/[id]/import/page.tsx", "attendance session import page"],
  ["src/app/admin/attendance/[id]/import/AttendanceCsvImport.tsx", "attendance CSV import component"],
]) {
  const source = readFileSync(file, "utf8");
  assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}/, label + " contains no hexadecimal color literals");
}
assert.ok(css.includes("--fpct-attendance-upload-border:#bdc9bd;"), "attendance upload border token preserves its original value");
assert.ok(css.includes("--fpct-attendance-upload-surface:#fafbf8;"), "attendance upload surface token preserves its original value");
console.log("PASS attendance register and CSV import workflow use the shared semantic palette");

const ministryTokens = [
  "--fpct-ministry-page:#f6f6f2;", "--fpct-ministry-text:#263b30;", "--fpct-ministry-back-link:#7b847c;",
  "--fpct-ministry-accent:#a18450;", "--fpct-ministry-muted:#6c766e;", "--fpct-ministry-brand:#173d30;",
  "--fpct-ministry-border:#e1e3dc;", "--fpct-ministry-border-muted:#d9ded6;", "--fpct-ministry-link:#315b46;",
  "--fpct-ministry-status-active:#41634a;", "--fpct-ministry-status-inactive:#8b8170;", "--fpct-ministry-muted-quiet:#858d83;",
  "--fpct-ministry-muted-secondary:#899188;", "--fpct-ministry-copy:#667168;", "--fpct-ministry-input-border:#dfe4dc;",
  "--fpct-ministry-hover-border:#9eaa9d;", "--fpct-ministry-divider:#edf0ea;",
];
for (const token of ministryTokens) assert.ok(css.includes(token), "ministry token preserves its original value: " + token);
for (const file of ["src/app/admin/ministries/page.tsx", "src/app/admin/ministries/import/page.tsx", "src/app/admin/ministries/MinistryCreateForm.tsx"]) {
  assert.doesNotMatch(readFileSync(file, "utf8"), /#[0-9a-fA-F]{3,8}/, file + " contains no hexadecimal color literals");
}
console.log("PASS ministry workspace, creation form and CSV import use semantic tokens");
const ministryDetail = readFileSync("src/app/admin/ministries/[id]/MinistryDetail.tsx", "utf8");
const ministryDetailPage = readFileSync("src/app/admin/ministries/[id]/page.tsx", "utf8");
for (const token of [
  "--fpct-ministry-status-copy:#53685a;", "--fpct-ministry-copy-quiet:#7a847b;", "--fpct-ministry-remove:#8b5146;",
  "--fpct-ministry-border-action:#dce5dc;", "--fpct-ministry-border-grid:#e8eae4;", "--fpct-ministry-divider-soft:#edf0e9;",
  "--fpct-ministry-attendance-surface:#f4f7f2;", "--fpct-ministry-metric-surface:#fafbf8;"
]) assert.ok(css.includes(token), "ministry detail token preserves its original value: " + token);
for (const [path, source] of [["ministry detail workspace", ministryDetail], ["ministry detail route", ministryDetailPage]]) {
  assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}/, path + " contains no hexadecimal color literals");
}
for (const marker of ["/assignments", "/activities/", "attendance_session_id", "activityPagination", "canManage", "canUpdate"]) assert.ok(ministryDetail.includes(marker), "ministry detail workflow remains wired: " + marker);
assert.ok(ministryDetailPage.includes("hasPermission(s.user.id,\"ministries\",[\"read\"])"), "ministry detail retains read permission gate");
console.log("PASS ministry detail workspace and route use semantic tokens without changing workflows or permissions");


const workspaceTokens = [
  "--fpct-admin-workspace-page:#f6f6f2;", "--fpct-admin-workspace-text:#263b30;",
  "--fpct-admin-workspace-back-link:#7b847c;", "--fpct-admin-workspace-accent:#a18450;",
  "--fpct-admin-workspace-muted:#6c766e;", "--fpct-admin-workspace-history-border:#cfd6cd;",
];
for (const token of workspaceTokens) assert.ok(css.includes(token), "workspace token preserves its original value: " + token);
for (const file of ["src/app/admin/care/page.tsx", "src/app/admin/requests/page.tsx"]) {
  assert.doesNotMatch(readFileSync(file, "utf8"), /#[0-9a-fA-F]{3,8}/, file + " contains no hexadecimal color literals");
}
console.log("PASS pastoral care and service request workspace headers use shared semantic tokens");

const auditPage = readFileSync("src/app/admin/audit/page.tsx", "utf8");
assert.ok(css.includes("--fpct-audit-table-head:#f1f2ec;"), "audit table heading token preserves its original value");
assert.ok(css.includes("--fpct-admin-workspace-action:#263b30;"), "audit action background token preserves its original value");
assert.doesNotMatch(auditPage, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "audit history page contains no arbitrary hexadecimal color utility classes");
for (const token of [
  "var(--fpct-admin-workspace-page)",
  "var(--fpct-admin-workspace-text)",
  "var(--fpct-admin-workspace-action)",
  "var(--fpct-admin-workspace-back-link)",
  "var(--fpct-admin-workspace-muted)",
  "var(--fpct-attendance-status-border)",
  "var(--fpct-attendance-status-surface)",
  "var(--fpct-attendance-status-text)",
  "var(--fpct-audit-table-head)",
]) assert.ok(auditPage.includes(token), "audit history uses shared semantic token " + token);
console.log("PASS audit history uses shared semantic tokens and preserves its existing palette");
const settingsPage = readFileSync("src/app/admin/settings/page.tsx", "utf8");
const settingsForm = readFileSync("src/app/admin/settings/ChurchSettingsForm.tsx", "utf8");
for (const token of [
  "--fpct-admin-settings-label:#647067;",
  "--fpct-admin-settings-control-border:#dfe2d9;",
  "--fpct-admin-settings-disabled-surface:#f4f5f1;",
]) assert.ok(css.includes(token), "settings token preserves its original value: " + token);
for (const [source, label] of [[settingsPage, "church settings page"], [settingsForm, "church settings form"]]) {
  assert.doesNotMatch(source, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, label + " contains no arbitrary hexadecimal color utility classes");
}
assert.ok(settingsPage.includes("var(--fpct-admin-workspace-page)"), "settings page uses the shared workspace page token");
assert.ok(settingsForm.includes("var(--fpct-admin-settings-control-border)"), "settings controls use the semantic control border token");
assert.ok(settingsForm.includes("var(--fpct-admin-settings-disabled-surface)"), "disabled settings controls use the semantic disabled surface token");
console.log("PASS church settings page and form use shared semantic tokens without changing behavior");
const automationPage = readFileSync("src/app/admin/automation/page.tsx", "utf8");
for (const token of [
  "--fpct-admin-workspace-heading:#203b30;",
  "--fpct-admin-workspace-copy:#526257;",
  "--fpct-admin-automation-success-border:#d7e5d8;",
  "--fpct-admin-automation-success-surface:#f2f7f1;",
  "--fpct-admin-automation-success-text:#315b46;",
  "--fpct-admin-automation-idle-surface:#f8f8f4;",
  "--fpct-admin-automation-idle-text:#68736a;",
]) assert.ok(css.includes(token), "automation token preserves its original value: " + token);
assert.doesNotMatch(automationPage, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "automation page contains no arbitrary hexadecimal color utility classes");
assert.ok(automationPage.includes("var(--fpct-admin-automation-success-surface)"), "successful automation status uses its semantic surface token");
assert.ok(automationPage.includes("var(--fpct-admin-automation-idle-surface)"), "scheduled automation status uses its semantic surface token");
console.log("PASS automation status page uses shared semantic tokens without changing job behavior");
const ministryReportsPage = readFileSync("src/app/admin/reports/ministry/MinistryReportsWorkspace.tsx", "utf8");
for (const token of [
  "--fpct-ministry-report-label:#425348;",
  "--fpct-ministry-report-input-border:#dfe5df;",
  "--fpct-ministry-report-success-surface:#edf4ed;",
  "--fpct-ministry-report-success-text:#315c3d;",
  "--fpct-ministry-report-error-surface:#fff0ee;",
  "--fpct-ministry-report-error-text:#a33b30;",
  "--fpct-ministry-report-panel-border:#e1e6df;",
  "--fpct-ministry-report-metric-surface:#f6f7f3;",
  "--fpct-ministry-report-trend-surface:#f8faf6;",
  "--fpct-ministry-report-card-border:#e5eae2;",
  "--fpct-ministry-report-progress-track:#e9eee7;",
  "--fpct-ministry-report-progress-fill:#527b5a;",
  "--fpct-ministry-report-point-surface:#f6f8f4;",
  "--fpct-ministry-report-delta:#526c56;",
  "--fpct-ministry-report-link:#456b4e;",
  "--fpct-ministry-report-goal-border:#e5e9e3;",
  "--fpct-ministry-report-remove:#9a5148;",
  "--fpct-ministry-report-button-border:#d7ded5;",
  "--fpct-ministry-report-action:#294c35;",
  "--fpct-ministry-report-eyebrow:#9a8151;",
  "--fpct-ministry-report-status-surface:#f0f3ed;",
  "--fpct-ministry-report-feedback-surface:#fff8e9;",
  "--fpct-ministry-report-divider:#e7ebe5;",
  "--fpct-ministry-report-history-divider:#edf0eb;",
]) assert.ok(css.includes(token), "ministry report token preserves its original value: " + token);
assert.doesNotMatch(ministryReportsPage, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "ministry report workspace contains no arbitrary hexadecimal color utility classes");
assert.ok(ministryReportsPage.includes("var(--fpct-ministry-report-progress-fill)"), "goal progress retains its semantic fill token");
assert.ok(ministryReportsPage.includes("var(--fpct-ministry-report-error-surface)"), "error feedback retains its semantic surface token");
console.log("PASS ministry report workspace uses shared semantic tokens and preserves its existing palette");
const reportsSummaryPage = readFileSync("src/app/admin/reports/page.tsx", "utf8");
assert.ok(css.includes("--fpct-report-delivery-error:#8b3333;"), "failed report delivery text token preserves its original value");
assert.doesNotMatch(reportsSummaryPage, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "reports summary page contains no arbitrary hexadecimal color utility classes");
assert.ok(reportsSummaryPage.includes("var(--fpct-ministry-back-link)"), "report summary metadata uses the existing ministry back-link token");
assert.ok(reportsSummaryPage.includes("var(--fpct-report-delivery-error)"), "failed report delivery detail uses its semantic error token");
console.log("PASS reports summary page uses shared semantic tokens without changing report calculations or permissions");
const monthlyRecipients = readFileSync("src/app/admin/reports/MonthlyRecipients.tsx", "utf8");
for (const token of [
  "--fpct-report-recipient-muted:#657269;",
  "--fpct-report-recipient-border:#dfe5df;",
  "--fpct-report-recipient-input:#ffffff;",
  "--fpct-report-recipient-action:#20372a;",
  "--fpct-report-recipient-on-action:#ffffff;",
  "--fpct-report-recipient-success:#28734b;",
  "--fpct-report-recipient-error:#b42318;",
]) assert.ok(css.includes(token), "monthly recipient token preserves its original value: " + token);
assert.doesNotMatch(monthlyRecipients, /(?:background|color):"#(?:[0-9a-fA-F]{3,8})"/, "monthly recipient actions and feedback use semantic color tokens");
assert.ok(monthlyRecipients.includes("var(--wm-muted,var(--fpct-report-recipient-muted))"), "recipient labels preserve the existing admin muted variable and fallback");
assert.ok(monthlyRecipients.includes("var(--wm-border,var(--fpct-report-recipient-border))"), "recipient controls preserve the existing admin border variable and fallback");
console.log("PASS monthly recipient management uses shared semantic color tokens");
const communicationFiles = [
  "src/app/admin/communication/CampaignDraftEditor.tsx",
  "src/app/admin/communication/CommunicationWorkspace.tsx",
  "src/app/admin/communication/page.tsx",
  "src/app/admin/communication/UncertainCampaignRetry.tsx",
].map((path) => [path, readFileSync(path, "utf8")]);
for (const token of [
  "--fpct-communication-divider:#e1e2da;",
  "--fpct-communication-muted:#8a927f;",
  "--fpct-communication-notice-border:#d8dfd5;",
  "--fpct-communication-warning:#8a6b39;",
  "--fpct-communication-tab-muted:#526156;",
  "--fpct-communication-retry-text:#6a502a;",
]) assert.ok(css.includes(token), "communication token preserves its original value: " + token);
for (const [path, source] of communicationFiles) {
  assert.doesNotMatch(source, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
}
assert.ok(communicationFiles[0][1].includes("var(--fpct-admin-settings-control-border)"), "campaign editor uses shared settings control border token");
assert.ok(communicationFiles[3][1].includes("var(--fpct-communication-retry-text)"), "uncertain campaign retry uses semantic warning text token");
console.log("PASS communication workspace, campaign editor and retry controls use shared semantic tokens");
const financeAuditPage = readFileSync("src/app/admin/finance/audit/page.tsx", "utf8");
assert.ok(css.includes("--fpct-finance-audit-error-border:#ead4d4;"), "finance audit error border token preserves its original value");
assert.ok(css.includes("--fpct-finance-audit-pagination-border:#d8ddd5;"), "finance audit pagination border token preserves its original value");
assert.doesNotMatch(financeAuditPage, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "finance audit history contains no arbitrary hexadecimal color utility classes");
assert.ok(financeAuditPage.includes("var(--fpct-audit-table-head)"), "finance audit table uses the shared audit heading token");
assert.ok(financeAuditPage.includes("var(--fpct-attendance-status-surface)"), "finance audit resource labels use the shared status surface token");
console.log("PASS finance audit history uses shared semantic tokens without changing audit data or filters");const financeImportFiles = [
  "src/app/admin/finance/FinanceCsvImport.tsx",
  "src/app/admin/finance/FinancePeriodControls.tsx",
].map((path) => [path, readFileSync(path, "utf8")]);
for (const token of [
  "--fpct-finance-heading:#203b30;",
  "--fpct-finance-link:#315b46;",
  "--fpct-finance-import-drop-border:#bdc9bd;",
  "--fpct-finance-error-surface:#fbf1f1;",
  "--fpct-finance-success-surface:#f1f6ef;",
  "--fpct-finance-metric-surface:#f4f5ef;",
  "--fpct-finance-panel-border:#e1e3dc;",
  "--fpct-finance-action:#173d30;",
]) assert.ok(css.includes(token), "finance workspace token preserves its original value: " + token);
for (const [path, source] of financeImportFiles) {
  assert.doesNotMatch(source, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
}
assert.ok(financeImportFiles[0][1].includes("var(--fpct-finance-import-drop-surface)"), "CSV import drop zone uses its semantic surface token");
assert.ok(financeImportFiles[1][1].includes("var(--fpct-finance-metric-surface)"), "period metrics use their semantic surface token");
assert.ok(financeImportFiles[1][1].includes("/api/finance/periods"), "period workflow API remains wired");
console.log("PASS finance CSV import and period controls use semantic tokens without changing finance workflows");
const financeWorkspace = readFileSync("src/app/admin/finance/FinanceWorkspace.tsx", "utf8");
for (const token of [
  "--fpct-finance-table-head:#f1f2ec;",
  "--fpct-finance-reversal-border:#eadede;",
  "--fpct-finance-pagination-disabled:#9aa198;",
  "--fpct-finance-pagination-muted:#68736b;",
]) assert.ok(css.includes(token), "finance workspace token preserves its original value: " + token);
assert.doesNotMatch(financeWorkspace, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, "finance workspace contains no arbitrary hexadecimal color utility classes");
assert.ok(financeWorkspace.includes("var(--fpct-finance-success-border)"), "expense approval action retains its semantic success border token");
assert.ok(financeWorkspace.includes("var(--fpct-finance-reversal-border)"), "giving reversal action retains its semantic border token");
assert.ok(financeWorkspace.includes("var(--fpct-finance-pagination-disabled)"), "disabled pagination retains its semantic muted token");
console.log("PASS finance workspace uses semantic tokens without changing giving, expense, receipt or approval workflows");
assert.ok(css.includes("--fpct-finance-status-muted:#667168;"), "finance status text token preserves its original value");
const financeLandingPages = [
  "src/app/admin/finance/page.tsx",
  "src/app/admin/finance/import-expenses/page.tsx",
  "src/app/admin/finance/import-giving/page.tsx",
].map((path) => [path, readFileSync(path, "utf8")]);
for (const token of [
  "--fpct-admin-workspace-page:#f6f6f2;",
  "--fpct-admin-workspace-text:#263b30;",
  "--fpct-admin-workspace-back-link:#7b847c;",
  "--fpct-admin-workspace-accent:#a18450;",
  "--fpct-admin-workspace-muted:#6c766e;",
  "--fpct-admin-workspace-history-border:#cfd6cd;",
  "--fpct-ministry-border-muted:#d9ded6;",
  "--fpct-ministry-link:#315b46;",
  "--fpct-admin-workspace-heading:#203b30;",
]) assert.ok(css.includes(token), "finance landing-page shared token preserves its original value: " + token);
for (const [path, source] of financeLandingPages) {
  assert.doesNotMatch(source, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
}
assert.ok(financeLandingPages[0][1].includes("/admin/finance/import-giving"), "finance shell retains the giving CSV import destination");
assert.ok(financeLandingPages[0][1].includes("/admin/finance/import-expenses"), "finance shell retains the expense CSV import destination");
assert.ok(financeLandingPages[0][1].includes("hasPermission"), "finance shell retains its permission checks");
assert.ok(financeLandingPages[1][1].includes('<FinanceCsvImport kind="expenses"/>'), "expense import landing page retains its importer");
assert.ok(financeLandingPages[2][1].includes('<FinanceCsvImport kind="giving"/>'), "giving import landing page retains its importer");
console.log("PASS finance page shell and CSV import landing pages use shared semantic tokens without changing routes, permissions or importer wiring");

const contentFormPaths = [
  "src/app/admin/content/import/page.tsx",
  "src/app/admin/content/EventCreateForm.tsx",
  "src/app/admin/content/SermonCreateForm.tsx",
  "src/app/admin/content/EventReportEditor.tsx",
  "src/app/admin/content/ContentEditForm.tsx",
];
const contentFormSources = contentFormPaths.map((path) => [path, readFileSync(path, "utf8")]);
assert.ok(css.includes("--fpct-content-action-muted:#526b58;"), "content action token preserves its original value");
for (const [path, source] of contentFormSources) {
  assert.doesNotMatch(source, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
}
assert.ok(contentFormSources[0][1].includes("/api/content/import"), "content CSV import endpoint remains wired");
assert.ok(contentFormSources[1][1].includes("action={submit}"), "event creation form action remains wired");
assert.ok(contentFormSources[2][1].includes("action={submit}"), "publication creation form action remains wired");
assert.ok(contentFormSources[3][1].includes("/api/events/\${event.id}"), "event report update endpoint remains wired");
assert.ok(contentFormSources[4][1].includes("/api/sermons/\${item.id}"), "publication edit endpoint remains wired");
console.log("PASS content import, event/publication forms and report editors use semantic tokens without changing workflows");

function listContentStudioFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = directory + "/" + entry.name;
    return entry.isDirectory() ? listContentStudioFiles(fullPath) : /\.(tsx|ts)$/.test(entry.name) ? [fullPath] : [];
  });
}
const contentStudioPaths = listContentStudioFiles("src/app/admin/content");
for (const path of contentStudioPaths) {
  const source = readFileSync(path, "utf8");
  assert.doesNotMatch(source, /(?:text|bg|border|divide)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
}
for (const token of [
  "--fpct-content-load-error-text:#805c2d;",
  "--fpct-content-waitlist-border:#d8e2d8;",
  "--fpct-content-media-control-border:#dfe3da;",
  "--fpct-content-recovery-notice-border:#dfe3dc;",
  "--fpct-content-load-error-border:#e7c9a4;",
  "--fpct-content-rights-border:#e7d8b7;",
  "--fpct-content-recovery-notice-surface:#f8f9f5;",
  "--fpct-content-load-error-surface:#fff8ec;",
  "--fpct-content-rights-surface:#fffdf7;",
]) assert.ok(css.includes(token), "content semantic token preserves its original value: " + token);
const contentPage = readFileSync("src/app/admin/content/ContentWorkspace.tsx", "utf8");
const mediaUpload = readFileSync("src/app/admin/content/MediaCreateForm.tsx", "utf8");
const mediaRecovery = readFileSync("src/app/admin/content/MediaRecoveryPanel.tsx", "utf8");
const mediaVisibility = readFileSync("src/app/admin/content/MediaVisibilityButton.tsx", "utf8");
const mediaDelete = readFileSync("src/app/admin/content/MediaDeleteButton.tsx", "utf8");
const roster = readFileSync("src/app/admin/content/events/[id]/RegistrationRoster.tsx", "utf8");
const waitlist = readFileSync("src/app/admin/content/events/[id]/WaitlistManager.tsx", "utf8");
for (const type of ["events", "publications", "media"]) assert.ok(contentPage.includes("/api/content/export?type=" + type), "content studio retains " + type + " export");
assert.ok(mediaUpload.includes("action={submit}"), "media upload form action remains wired");
assert.ok(mediaRecovery.includes("reconcile(item)"), "media recovery reconciliation action remains wired");
assert.ok(mediaVisibility.includes("updateVisibility(false)") && mediaVisibility.includes("submitRights"), "media visibility and publication-rights workflows remain wired");
assert.ok(mediaDelete.includes("remove()"), "media deletion action remains wired");
assert.ok(roster.includes("fetch(") && roster.includes("registration"), "event registration roster data workflow remains wired");
assert.ok(waitlist.includes("fetch(") && waitlist.includes("waitlist"), "event waitlist workflow remains wired");
console.log("PASS all Content Studio routes and media/registration/waitlist interfaces use semantic tokens without changing workflows");
const memberPaths = [
  "src/app/admin/members/page.tsx",
  "src/app/admin/members/[id]/page.tsx",
  "src/app/admin/members/new/page.tsx",
  "src/app/admin/members/import/page.tsx",
];
const memberSources = memberPaths.map((path) => [path, readFileSync(path, "utf8")]);
for (const [path, source] of memberSources) assert.doesNotMatch(source, /(?:text|bg|border|divide|hover:bg|hover:text)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
for (const token of [
  "--fpct-member-portal-status-text:#334a3b;",
  "--fpct-member-profile-help:#748075;",
  "--fpct-member-profile-muted:#758075;",
  "--fpct-member-notice-text:#766d55;",
  "--fpct-member-count-muted:#8b938b;",
  "--fpct-member-search-hover:#e2e8df;",
  "--fpct-member-notice-border:#e8e5d8;",
  "--fpct-member-notice-surface:#faf9f4;",
]) assert.ok(css.includes(token), "member semantic token preserves its original value: " + token);
assert.ok(memberSources[0][1].includes("hasPermission") && memberSources[0][1].includes("pageHref"), "member directory retains permissions and pagination");
assert.ok(memberSources[0][1].includes("/api/members/export") && memberSources[3][1].includes("/api/members/import"), "member CSV export and import routes remain wired");
assert.ok(memberSources[1][1].includes("portalStatus") && memberSources[1][1].includes("attendance"), "member profile retains portal status and attendance history");
assert.ok(memberSources[2][1].includes("<MemberForm") && memberSources[2][1].includes("canInviteAccount"), "member registration form and account invitation gate remain wired");
console.log("PASS member directory, profile, registration and CSV import use semantic tokens without changing workflows");
const serviceRequestWorkspace = readFileSync("src/modules/service-requests/presentation/ServiceRequestWorkspace.tsx", "utf8");
for (const token of [
  "--fpct-service-request-border:#e1e3dc;", "--fpct-service-request-muted:#7b847c;", "--fpct-service-request-accent:#a18450;",
  "--fpct-service-request-heading:#263b30;", "--fpct-service-request-secondary:#778078;", "--fpct-service-request-status-surface:#f1f3ef;",
  "--fpct-service-request-confidential-surface:#f7ece9;", "--fpct-service-request-confidential-text:#92574c;", "--fpct-service-request-copy:#59675d;",
  "--fpct-service-request-feedback-border:#dce5dc;", "--fpct-service-request-feedback-surface:#f2f6f1;", "--fpct-service-request-feedback-text:#315b46;",
  "--fpct-service-request-control-border:#dfe4dc;", "--fpct-service-request-action:#173d30;", "--fpct-service-request-note-surface:#f5f6f2;",
  "--fpct-service-request-divider:#edf0ea;", "--fpct-service-request-empty-border:#d7ded5;"
]) assert.ok(css.includes(token), "service request token preserves original palette value: " + token);
assert.doesNotMatch(serviceRequestWorkspace, /#[0-9a-fA-F]{3,8}/, "service request workspace contains no hexadecimal color literals");
for (const marker of ["canReview&&", "canAssign&&", "item.confidentiality===\"pastoral\"", "person.role", "decisionNote", "staffNote", "nextStatuses", "/api/service-requests/", "router.refresh()", "pagination.totalPages", "pageHref("]) assert.ok(serviceRequestWorkspace.includes(marker), "service request review and confidentiality workflow remains wired: " + marker);
console.log("PASS service request review queue uses semantic tokens without changing permissions, confidentiality or review actions");

const sharedAdminPaths = [
  "src/app/admin/DashboardClient.tsx",
  "src/app/admin/DomainCsvImport.tsx",
  "src/app/admin/error.tsx",
  "src/app/admin/loading.tsx",
];
const sharedAdminSources = sharedAdminPaths.map((path) => [path, readFileSync(path, "utf8")]);
for (const [path, source] of sharedAdminSources) assert.doesNotMatch(source, /(?:text|bg|border|divide|hover:bg|hover:text)-\[#(?:[0-9a-fA-F]{3,8})\]/, path + " contains no arbitrary hexadecimal color utility classes");
for (const token of [
  "--fpct-admin-import-drop-border:#bdc9bd;",
  "--fpct-admin-import-drop-surface:#fafbf8;",
  "--fpct-admin-skeleton-block:#e3e8df;",
  "--fpct-admin-skeleton-copy:#e9ece6;",
  "--fpct-admin-skeleton-row:#f1f3ee;",
]) assert.ok(css.includes(token), "shared admin semantic token preserves its original value: " + token);
assert.ok(sharedAdminSources[0][1].includes("props.recentMembers.slice") && sharedAdminSources[0][1].includes("/admin/members"), "dashboard retains recent-member data and navigation");
assert.ok(sharedAdminSources[1][1].includes("run(false)") && sharedAdminSources[1][1].includes("run(true)") && sharedAdminSources[1][1].includes("all-or-nothing"), "shared CSV importer retains validation and atomic import actions");
assert.ok(sharedAdminSources[2][1].includes("reset()") && sharedAdminSources[2][1].includes('href="/admin"'), "admin error recovery and workspace navigation remain wired");
assert.ok(sharedAdminSources[3][1].includes('aria-busy="true"') && sharedAdminSources[3][1].includes("animate-pulse"), "admin loading state retains accessibility and loading presentation");
console.log("PASS shared Admin Studio dashboard, CSV importer, error and loading states use semantic tokens without changing workflows");
const globalStyles = readFileSync("src/app/globals.css", "utf8");
const adminStyleStart = globalStyles.indexOf(".fpct-dashboard {");
assert.ok(adminStyleStart >= 0, "admin global style block exists");
const adminStyleBlock = globalStyles.slice(adminStyleStart);
assert.doesNotMatch(adminStyleBlock, /#[0-9a-fA-F]{3,8}/, "admin global styles contain no hard-coded hexadecimal colors");
for (const token of [
  "--fpct-admin-wm-workspace-page:#f4f6f9;",
  "--fpct-admin-wm-interface-text:#212529;",
  "--fpct-admin-wm-sidebar-dark:#171e2b;",
  "--fpct-admin-wm-action-accent:#2563eb;",
  "--fpct-admin-wm-success-accent:#10b981;",
  "--fpct-admin-wm-auth-background:#1e293b;",
  "--fpct-admin-wm-print-border:#ddd;",
]) assert.ok(css.includes(token), "Admin shell semantic token preserves its original value: " + token);
assert.ok(adminStyleBlock.includes("var(--fpct-admin-wm-workspace-page)") && adminStyleBlock.includes(".wm-admin.dark"), "Admin shell retains light and dark theme wiring");
assert.ok(adminStyleBlock.includes(".wm-report-actions") && adminStyleBlock.includes("@media print"), "Admin report and print styles remain wired");
console.log("PASS Admin Studio global shell, light/dark palette, authentication and report styles use semantic tokens without changing original values");const careWorkspace = readFileSync("src/modules/care/presentation/CareWorkspace.tsx", "utf8");
for (const token of [
  "--fpct-care-border:#e1e3dc;", "--fpct-care-text:#263b30;", "--fpct-care-focus:#6c806e;", "--fpct-care-action:#173d30;",
  "--fpct-care-heading:#203b30;", "--fpct-care-secondary:#778078;", "--fpct-care-divider:#edf0ea;", "--fpct-care-status-border:#dce5dc;",
  "--fpct-care-status-text:#315b46;", "--fpct-care-disabled:#a0a69e;", "--fpct-care-feedback-surface:#f2f6f1;", "--fpct-care-status-copy:#58705d;",
  "--fpct-care-muted:#899188;", "--fpct-care-copy:#58645c;", "--fpct-care-response-border:#8da78f;", "--fpct-care-response-surface:#f5f8f3;",
  "--fpct-care-response-text:#526458;", "--fpct-care-note-border:#b9c6b7;", "--fpct-care-note-text:#68766c;", "--fpct-care-case-accent:#8b7651;"
]) assert.ok(css.includes(token), "pastoral care token preserves its original value: " + token);
assert.doesNotMatch(careWorkspace, /#[0-9a-fA-F]{3,8}/, "pastoral care workspace contains no hexadecimal color literals");
for (const marker of ["permissions.prayerCreate&&", "permissions.prayerUpdate&&", "permissions.caseCreate&&", "permissions.caseUpdate&&", "permissions.discipleshipCreate&&", "permissions.discipleshipManage&&", "p.confidentiality===\"pastoral\"", "responseNotes", "memberResponse", "visibility:String(data.get(\"visibility\"))", "/api/care/prayer", "/api/care/cases", "/api/care/discipleship", "Pagination kind=\"prayer\"", "Pagination kind=\"case\""]) assert.ok(careWorkspace.includes(marker), "pastoral care authorization, confidentiality or workflow remains wired: " + marker);
console.log("PASS pastoral care workspace uses semantic tokens without changing prayer confidentiality, case notes, discipleship or pagination workflows");const memberForm = readFileSync("src/modules/members/presentation/MemberForm.tsx", "utf8");
for (const token of ["--fpct-member-form-input-border:#dfe3dc;", "--fpct-member-form-input-text:#243b30;", "--fpct-member-form-focus:#315b46;", "--fpct-member-form-label:#68736b;", "--fpct-member-form-divider:#e6e8e2;", "--fpct-member-form-accent:#a18450;", "--fpct-member-form-heading:#203b30;", "--fpct-member-form-private-help:#778078;", "--fpct-member-form-guidance:#7b847c;", "--fpct-member-form-action:#173d30;", "--fpct-member-form-action-hover:#285541;"]) assert.ok(css.includes(token), "member form token preserves its original value: " + token);
assert.doesNotMatch(memberForm, /#[0-9a-fA-F]{3,8}/, "member create/edit form contains no hexadecimal color literals");
for (const marker of ["canManagePrivateFields &&", "canInviteAccount", "firstName:", "dateOfBirth:", "emergencyContactName:", "notes:", "ministryInterests:", "preferredLocale:", "mode === \"create\" ? \"POST\" : \"PATCH\"", "/api/members/", "/invite", "router.push", "router.refresh", "setError(", "setSuccess("]) assert.ok(memberForm.includes(marker), "member form submission, private-field gate or invitation workflow remains wired: " + marker);
console.log("PASS member create/edit form uses semantic tokens without changing field privacy, validation, save or invitation workflows");


const accountSecurity = readFileSync("src/modules/members/presentation/AccountSecurity.tsx", "utf8");
const inviteMemberAccount = readFileSync("src/modules/members/presentation/InviteMemberAccountButton.tsx", "utf8");
const linkMemberAccount = readFileSync("src/modules/members/presentation/LinkMemberAccountButton.tsx", "utf8");
for (const token of ["--fpct-account-security-input-border:#dfe3dc;", "--fpct-account-security-focus:#315b46;", "--fpct-account-security-label:#68736b;", "--fpct-account-security-muted:#879087;", "--fpct-account-security-divider:#e4e7df;", "--fpct-account-security-heading:#203b30;", "--fpct-account-security-action:#173d30;", "--fpct-account-security-device-muted:#748075;", "--fpct-account-security-row-muted:#7b847c;", "--fpct-account-security-current-bg:#edf3ed;", "--fpct-account-security-current-text:#315b46;", "--fpct-account-security-row-divider:#edf0ea;", "--fpct-account-security-revoke:#9b5542;", "--fpct-account-security-feedback-border:#e1e5dc;", "--fpct-account-security-feedback-bg:#f8faf6;", "--fpct-account-security-feedback-text:#536b58;", "--fpct-member-access-divider:#e8eae4;", "--fpct-member-access-heading:#334a3b;", "--fpct-member-access-muted:#7a837a;", "--fpct-member-access-action-border:#c9d5ca;", "--fpct-member-access-action-text:#315b46;", "--fpct-member-access-action-hover:#f3f6f1;", "--fpct-member-access-feedback:#536b58;"]) assert.ok(css.includes(token), "member account token preserves its original value: " + token);
for (const [source,label] of [[accountSecurity,"account security"],[inviteMemberAccount,"member account invitation"],[linkMemberAccount,"member account linking"]]) assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}/, label + " contains no hexadecimal color literals");
for (const marker of ["/api/members/me/sessions", "/api/members/me/password", "newPassword.length<12", "window.confirm(c.ask)", "sessionId:s.id", "setSessions(v=>v.filter"]) assert.ok(accountSecurity.includes(marker), "account security password/session workflow remains wired: " + marker);
for (const marker of ["/invite", "window.confirm", "router.refresh()", "Password setup link sent.", "setBusy(false)"]) assert.ok(inviteMemberAccount.includes(marker), "member invitation workflow remains wired: " + marker);
for (const marker of ["/link-account", "Verified account linked.", "router.refresh()", "setBusy(false)"]) assert.ok(linkMemberAccount.includes(marker), "verified account linking workflow remains wired: " + marker);
console.log("PASS member account security, invitation and verified-account linking use semantic tokens without changing workflows");


const memberAccountClaim = readFileSync("src/modules/members/presentation/MemberAccountClaim.tsx", "utf8");
for (const token of ["--fpct-member-claim-action:#173d30;", "--fpct-member-claim-text:#263b30;", "--fpct-member-claim-link:#315b46;", "--fpct-member-claim-success-text:#3d6346;", "--fpct-member-claim-security-heading:#405347;", "--fpct-member-claim-description:#68746b;", "--fpct-member-claim-security-copy:#748075;", "--fpct-member-claim-footer:#899188;", "--fpct-member-claim-eyebrow:#a18450;", "--fpct-member-claim-card-border:#e1e5dc;", "--fpct-member-claim-security-border:#e6e9e2;", "--fpct-member-claim-footer-border:#edf0ea;", "--fpct-member-claim-success-bg:#eef5ed;", "--fpct-member-claim-page-bg:#f4f6f2;", "--fpct-member-claim-security-bg:#f8f9f6;"]) assert.ok(css.includes(token), "member claim token preserves its original value: " + token);
assert.doesNotMatch(memberAccountClaim, /#[0-9a-fA-F]{3,8}/, "member account claim contains no hexadecimal color literals");
for (const marker of ["/api/members/me/claim", "method: \"POST\"", "result.alreadyLinked", "router.refresh()", "verified ?", "MemberSignOutButton"]) assert.ok(memberAccountClaim.includes(marker), "member account claim workflow remains wired: " + marker);
console.log("PASS member account claim uses semantic tokens without changing verified-email linking safeguards");


const memberRoleManager = readFileSync("src/modules/members/presentation/MemberRoleManager.tsx", "utf8");
const memberSignOut = readFileSync("src/modules/members/presentation/MemberSignOutButton.tsx", "utf8");
for (const token of ["--fpct-member-role-card-border:#e1e3dc;", "--fpct-member-role-card-bg:#fafbf8;", "--fpct-member-role-eyebrow:#a18450;", "--fpct-member-role-label:#667168;", "--fpct-member-role-select-border:#dfe4dc;", "--fpct-member-role-action:#173d30;", "--fpct-member-role-feedback:#526b58;", "--fpct-member-role-guidance:#7b847c;", "--fpct-member-signout-link:#526b58;"]) assert.ok(css.includes(token), "member role/sign-out token preserves its original value: " + token);
for (const [source,label] of [[memberRoleManager,"member role manager"],[memberSignOut,"member sign-out"]]) assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}/, label + " contains no hexadecimal color literals");
for (const marker of ["/api/members/", "/role", "JSON.stringify({ role })", "setSavedRole(role)", "role===savedRole", "Super administrator only"]) assert.ok(memberRoleManager.includes(marker), "member role assignment safeguards remain wired: " + marker);
for (const marker of ["authClient.signOut()", "/login", "router.refresh()"]) assert.ok(memberSignOut.includes(marker), "member sign-out behavior remains wired: " + marker);
console.log("PASS member role manager and sign-out use semantic tokens without changing access or session behavior");


const memberSelfProfile = readFileSync("src/modules/members/presentation/MemberSelfProfile.tsx", "utf8");
for (const token of ["--fpct-member-self-action:#173d30;", "--fpct-member-self-heading:#203b30;", "--fpct-member-self-link:#315b46;", "--fpct-member-self-copy-strong:#344b3a;", "--fpct-member-self-feedback:#536b58;", "--fpct-member-self-label:#68736b;", "--fpct-member-self-muted:#748075;", "--fpct-member-self-secondary:#899188;", "--fpct-member-self-accent:#a18450;", "--fpct-member-self-input-border:#dfe3dc;", "--fpct-member-self-consent-border:#e1e5dc;", "--fpct-member-self-divider:#e4e7df;", "--fpct-member-self-link-hover:#f2f6f1;"]) assert.ok(css.includes(token), "member self-profile token preserves its original value: " + token);
assert.doesNotMatch(memberSelfProfile, /#[0-9a-fA-F]{3,8}/, "member self-profile contains no hexadecimal color literals");
for (const marker of ["/api/members/me", "PATCH", "preferred_name:", "email_communications_consent", "consentChanged", "setProfile({ ...profile, ...data.member })", "membership_status", "membership_correction", "preferred_locale"]) assert.ok(memberSelfProfile.includes(marker), "member self-profile API, consent, privacy and language behavior remains wired: " + marker);
console.log("PASS member self-profile uses semantic tokens without changing profile, consent or official-record protections");


const memberPortal=readFileSync("src/app/member/page.tsx","utf8");
const churchSchedule=readFileSync("src/app/components/ChurchSchedule.tsx","utf8");
assert.match(memberPortal,/ThemeToggle language="sw"/,"member portal exposes the global light/dark theme control");
assert.match(memberPortal,/var\(--fpct-public-page\)/,"member portal page uses the public semantic page token");
assert.match(memberPortal,/var\(--fpct-public-hero\)/,"member portal hero uses the public semantic hero token");
assert.match(churchSchedule,/var\(--fpct-public-surface\)/,"weekly schedule cards use the semantic surface token");
assert.doesNotMatch(memberPortal+"\n"+churchSchedule,/(?:text|bg|border|divide|hover:border)-\[#(?:[0-9a-fA-F]{3,8})\]/,"member portal and weekly schedule contain no hard-coded hex color utilities");
assert.match(css,/\.member-portal-page \.member-portal-primary-action\{color:#fff!important\}/,"member portal primary action maintains readable contrast");
console.log("PASS member portal and weekly schedule semantic theme tokens and theme switch");
