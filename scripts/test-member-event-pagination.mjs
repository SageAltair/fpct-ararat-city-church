import fs from "node:fs";
import assert from "node:assert/strict";

const repository = fs.readFileSync("src/modules/events/infrastructure/member-portal.ts", "utf8");
const page = fs.readFileSync("src/app/member/events/page.tsx", "utf8");
const method = repository.split("export async function getMemberEventOverview")[1]?.split("export async function registerLinkedMemberForEvent")[0] ?? "";

assert.ok(method, "member event overview query exists");
assert.ok(method.includes("SELECT count(*)::int AS total FROM app.church_events WHERE status='published' AND starts_at>=now() AND registration_required=true"));
assert.ok(method.includes("SELECT count(*)::int AS total FROM app.event_registrations r JOIN app.church_events e ON e.id=r.event_id WHERE r.member_id=$1"));
assert.ok(method.includes("ORDER BY e.starts_at ASC,e.created_at ASC,e.id ASC LIMIT $2 OFFSET $3"));
assert.ok(method.includes("WHERE r.member_id=$1 ORDER BY r.created_at DESC,r.id DESC LIMIT $2 OFFSET $3"));
assert.ok(method.includes("[member.id, pageSize, (upcomingPage - 1) * pageSize]"));
assert.ok(method.includes("[member.id, pageSize, (registrationPage - 1) * pageSize]"));
assert.ok(method.includes("Math.min(upcomingTotalPages, Math.max(1, Math.floor(requestedUpcomingPage) || 1))"));
assert.ok(method.includes("Math.min(registrationTotalPages, Math.max(1, Math.floor(requestedRegistrationPage) || 1))"));
assert.ok(page.includes("requireSession()"));
assert.ok(page.includes('hasPermission(session.user.id, "events", ["register_own"])'));
assert.ok(page.includes("getMemberEventOverview(session.user.id, requestedUpcomingPage, requestedRegistrationPage)"));
assert.ok(page.includes("upcomingPagination.totalPages > 1"));
assert.ok(page.includes("registrationPagination.totalPages > 1"));
assert.ok(page.includes("upcomingPage=") && page.includes("registrationPage="));
assert.ok(page.includes('rel="prev"') && page.includes('rel="next"'));
assert.ok(page.includes('previous: "Yaliyotangulia", next: "Yanayofuata"'));
console.log("PASS upcoming events and member registration history use independent bounded database pages");
console.log("PASS full-dataset counts, stable ordering, and page clamping contracts");
console.log("PASS member session/permission gate and independent bilingual navigation");
console.log("MEMBER_EVENT_PAGINATION_PASS");