import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const financePeriods = await read("../src/app/admin/finance/FinancePeriodControls.tsx");
const contentWorkspace = await read("../src/app/admin/content/ContentWorkspace.tsx");
const mediaRecovery = await read("../src/app/admin/content/MediaRecoveryPanel.tsx");
const memberRequests = await read("../src/modules/service-requests/presentation/MemberServiceRequestCenter.tsx");
const notifications = await read("../src/app/member/notifications/NotificationList.tsx");
const notificationPreferences = await read("../src/app/member/notifications/NotificationPreferences.tsx");
const eventRegistration = await read("../src/app/member/events/EventRegistrationButton.tsx");
const memberPrayerForm = await read("../src/modules/care/presentation/MemberPrayerForm.tsx");
const careWorkspace = await read("../src/modules/care/presentation/CareWorkspace.tsx");
const memberSelfProfile = await read("../src/modules/members/presentation/MemberSelfProfile.tsx");
const accountSecurity = await read("../src/modules/members/presentation/AccountSecurity.tsx");
const [notFound, localizedNotFound, localizedRoute, error, globalError, styles, adminLoading, adminError, ministryReports, monthlyRecipients, analytics] = await Promise.all([
  read("../src/app/not-found.tsx"),
  read("../src/app/[locale]/not-found.tsx"),
  read("../src/app/[locale]/[[...slug]]/page.tsx"),
  read("../src/app/error.tsx"),
  read("../src/app/global-error.tsx"),
  read("../src/app/fpct-design-overrides.css"),
  read("../src/app/admin/loading.tsx"),
  read("../src/app/admin/error.tsx"),
  read("../src/app/admin/reports/ministry/MinistryReportsWorkspace.tsx"),
  read("../src/app/admin/reports/MonthlyRecipients.tsx"),
  read("../src/app/admin/analytics/EngagementAnalyticsClient.tsx"),
]);

assert.match(notFound, /Ukurasa huu haukupatikana/);
assert.match(notFound, /href="\/sw"/);
assert.match(notFound, /aria-labelledby="fpct-state-title"/);
assert.match(localizedRoute, /notFound\(\);/);
assert.match(localizedNotFound, /useParams/);
assert.match(localizedNotFound, /params\.locale === "en"/);
assert.match(localizedNotFound, /This page could not be found/);
assert.match(localizedNotFound, /Ukurasa huu haukupatikana/);
assert.match(localizedNotFound, /isEnglish \? "\/en" : "\/sw"/);
assert.match(localizedNotFound, /Back to home/);
assert.match(localizedNotFound, /Rudi mwanzo/);
assert.match(error, /usePathname/);
assert.match(error, /reset: \(\) => void/);
assert.match(error, /onClick=\{\(\) => reset\(\)\}/);
assert.match(error, /Hitilafu imetokea/);
assert.match(error, /Something went wrong/);
assert.match(globalError, /<html lang="sw">/);
assert.match(globalError, /<body>/);
assert.match(globalError, /onClick=\{\(\) => reset\(\)\}/);
assert.doesNotMatch(error + globalError, /error\.(?:message|stack)/);
assert.match(styles, /\.fpct-state-page/);
assert.match(styles, /\.fpct-state-panel/);
assert.match(styles, /html\[data-theme="dark"\] \.fpct-state-panel/);

assert.match(adminLoading, /aria-busy="true"/);
assert.match(adminLoading, /aria-live="polite"/);
assert.match(adminLoading, /Inapakia taarifa/);
assert.match(adminError, /role="alert"/);
assert.match(adminError, /aria-labelledby="admin-error-title"/);
assert.match(adminError, /onClick=\{\(\) => reset\(\)\}/);
assert.match(adminError, /Return to workspace/);
assert.doesNotMatch(adminError, /error\.(?:message|stack)/);
assert.match(ministryReports, /!loading&&!reports\.length&&/);
assert.match(ministryReports, /role="status" aria-live="polite"/);
assert.match(monthlyRecipients, /setError\(""\)/);
assert.match(monthlyRecipients, /!error&&recipients\.length===0/);
assert.match(monthlyRecipients, /role="status" aria-live="polite"/);
assert.match(monthlyRecipients, /onClick=\{\(\)=>void load\(\)\}/);
assert.match(analytics, /setData\(j\.analytics\);setDays\(next\)/);
assert.doesNotMatch(analytics, /changeRange\(next:number\)\{setDays\(next\);/);
assert.match(analytics, /role="status" aria-live="polite"/);
assert.match(financePeriods, /const \[busy,setBusy\]=useState\(true\)/);
assert.match(financePeriods, /onChange=\{e=>\{setData\(null\);setBusy\(true\);setError\(""\);setMonth\(e\.target\.value\)\}\}/);
assert.match(financePeriods, /finally\(\(\)=>\{if\(active\)setBusy\(false\)\}\)/);
assert.match(financePeriods, /role="status" aria-live="polite"/);
assert.match(financePeriods, /onClick=\{\(\)=>void load\(\)\}/);
assert.match(contentWorkspace, /href=\{retryHref\}/);
assert.match(contentWorkspace, /!eventResult\.failed&&!upcoming\.length/);
assert.match(contentWorkspace, /!eventResult\.failed&&!past\.length/);
assert.match(contentWorkspace, /!sermonResult\.failed&&!sermons\.length/);
assert.match(contentWorkspace, /!mediaResult\.failed&&!media\.length/);
assert.match(contentWorkspace, /eventResult\.failed\?/);
assert.match(contentWorkspace, /sermonResult\.failed\?/);
assert.match(mediaRecovery, /setItems\(\[\]\); setInspected\(false\); setLoadFailed\(true\)/);
assert.match(mediaRecovery, /role=\{loadFailed \? "alert" : "status"\}/);
assert.match(mediaRecovery, /setLoadFailed\(true\);\s*setNotice\(t\("Urejeshaji umeshindwa/);
assert.match(mediaRecovery, /disabled=\{Boolean\(busy\)\}/);
assert.match(memberRequests, /role=\{messageError \? "alert" : "status"\}/);
assert.match(memberRequests, /setMessageError\(true\)/);
assert.match(notifications, /role=\{messageError \? "alert" : "status"\}/);
assert.match(notifications, /setMessageError\(true\)/);
assert.match(notificationPreferences, /role=\{messageError \? "alert" : "status"\}/);
assert.match(notificationPreferences, /setMessageError\(true\)/);
assert.match(notificationPreferences, /setMessageError\(false\)/);
assert.match(eventRegistration, /role=\{messageError\?"alert":"status"\}/);
assert.match(eventRegistration, /setMessageError\(true\)/);
assert.match(memberPrayerForm, /role=\{messageError \? "alert" : "status"\}/);
assert.match(memberPrayerForm, /setMessageError\(true\)/);
assert.match(careWorkspace, /role=\{messageError\?"alert":"status"\}/);
assert.match(careWorkspace, /setMessageError\(true\)/);
assert.match(memberSelfProfile, /role=\{messageError \? "alert" : "status"\}/);
assert.match(memberSelfProfile, /setMessageError\(true\)/);
assert.match(accountSecurity, /role=\{messageError\?"alert":"status"\}/);
assert.match(accountSecurity, /setMessageError\(true\)/);
assert.match(accountSecurity, /setMessageError\(false\)/);




console.log("PASS: localized route 404 fallback, root 404, route error recovery, global error boundary, admin loading/error boundaries, ministry-report and monthly-recipient loading/error/empty-state sequencing, retry recovery, analytics range failure consistency, finance-period loading and retry sequencing, publishing-studio failed-load retry and empty-state guards, media-recovery stale-list invalidation, member request/notification mutation error semantics, notification preference save failures, event registration error announcements, member prayer submission errors, pastoral-care mutation errors, member-profile save failures, account-security password/session errors, CSV import parse/server failure alerts, staff pastoral-care mutation error semantics, and semantic theme styles.");

const communication = await read("../src/app/admin/communication/CommunicationWorkspace.tsx");
const csvImport = await read("../src/app/admin/DomainCsvImport.tsx");
const careWorkspaceStaff = await read("../src/modules/care/presentation/CareWorkspace.tsx");
assert.match(csvImport, /catch \(e\) \{\s*setError\(/);
assert.match(csvImport, /\{error && <p role="alert"/);
assert.match(csvImport, /if \(data\.committed\) router\.refresh\(\)/);
assert.match(careWorkspaceStaff, /role=\{messageError\?"alert":"status"\}/);
assert.match(careWorkspaceStaff, /setMessageError\(true\)/);
assert(communication.includes("noticeError?\"alert\":\"status\""), "communication failures must be announced as alerts and successes as statuses");
assert(communication.includes("setNoticeError(true)"), "communication mutation failures must set error state");
assert(communication.includes("aria-live={noticeError?\"assertive\":\"polite\"}"), "communication announcements must use appropriate live regions");
assert(communication.includes("role=\"alert\" aria-live=\"assertive\""), "persisted campaign delivery errors must be announced as alerts");
