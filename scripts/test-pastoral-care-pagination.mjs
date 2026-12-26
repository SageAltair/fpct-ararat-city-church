import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository,page,workspace,api]=await Promise.all([
 read("../src/modules/care/infrastructure/repository.ts"),
 read("../src/app/admin/care/page.tsx"),
 read("../src/modules/care/presentation/CareWorkspace.tsx"),
 read("../src/app/api/care/cases/route.ts"),
]);
const prayers=repository.split("export async function listPrayerRequestsPage")[1]?.split("export async function getMyPrayerRequestsPage")[0]??"";
assert.ok(prayers,"dedicated paginated prayer request query exists");
for(const expected of ["const pageSize=20","count(*)::int AS total FROM app.prayer_requests p","p.submitted_by=$1","p.confidentiality=$2","CASE WHEN $1::text IS NULL THEN p.response_notes ELSE NULL END","CASE WHEN $1::text IS NULL THEN p.assigned_to ELSE NULL END","p.created_at DESC,p.id DESC","LIMIT $3 OFFSET $4","Math.min(totalPages,Math.max(1,Number.isFinite(requestedPage)"]) assert.ok(prayers.includes(expected),"prayer query missing: "+expected);
const cases=repository.split("export async function listPastoralCasesPage")[1]?.split("export async function createPastoralCase")[0]??"";
assert.ok(cases,"dedicated paginated pastoral case query exists");
for(const expected of ["count(*)::int AS total FROM app.pastoral_cases","x.visibility='pastoral' OR c.assigned_to=$1 OR c.opened_by=$1 OR x.created_by=$1","c.created_at DESC,c.id DESC","LIMIT $2 OFFSET $3","Math.min(totalPages,Math.max(1,Number.isFinite(requestedPage)"]) assert.ok(cases.includes(expected),"case query missing: "+expected);
for(const expected of ["hasPermission(s.user.id,\"prayer_requests\",[\"read\"])","hasPermission(s.user.id,\"prayer_requests\",[\"read_own\"])","hasPermission(s.user.id,\"pastoral_care\",[\"read\"])","s.user.role===\"church_admin\"?\"leadership\"","s.user.role!==\"member\"&&prayerReadOwn","listPrayerRequestsPage(","listPastoralCasesPage(","records_total:prayers.total","records_total:cases.total"]) assert.ok(page.includes(expected),"page missing: "+expected);
for(const expected of ["prayers.items.map","cases.items.map","kind===\"prayer\"","params.set(\"casePage\",String(casePage))","params.set(\"prayerPage\",String(prayerPage))","rel=\"prev\"","rel=\"next\"","{first} to {last} {ofLabel} {total}"]) assert.ok(workspace.includes(expected),"workspace missing: "+expected);
assert.ok(api.includes("hasPermission(s.user.id,\"pastoral_care\",[\"read\"])")&&api.includes("listPastoralCases(s.user.id)"),"existing API permission and list contract remain unchanged");
console.log("PASS prayer request pagination retains own-record and leadership-confidentiality predicates");
console.log("PASS pastoral case pagination retains actor-scoped case-team note visibility");
console.log("PASS both lists use bounded pages, full counts, clamped pages and deterministic ordering");
console.log("PASS permission gates, access audit metadata and independent page navigation remain intact");
console.log("PASS existing pastoral case API contract remains unchanged");
console.log("PASTORAL_CARE_PAGINATION_PASS");
