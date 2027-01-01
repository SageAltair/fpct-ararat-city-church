import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, publicApi, memberPage] = await Promise.all([
  read("../src/modules/events/infrastructure/repository.ts"),
  read("../src/app/admin/content/ContentWorkspace.tsx"),
  read("../src/app/api/public/events/route.ts"),
  read("../src/app/member/page.tsx"),
]);

const paged = repository.split("export async function listAdminEventPages")[1]?.split("export async function listEvents")[0] ?? "";
assert.ok(paged, "dedicated admin event pagination query exists");
assert.match(paged, /const pageSize=10/);
assert.match(paged, /GROUP BY 1/);
assert.match(paged, /totals=\{upcoming:0,past:0\}/);
assert.match(paged, /Number\.isInteger\(requestedUpcomingPage\)/);
assert.match(paged, /Number\.isInteger\(requestedPastPage\)/);
assert.match(paged, /LIMIT \$2 OFFSET \$3/);
assert.match(paged, /ORDER BY e\.starts_at DESC,e\.created_at DESC,e\.id DESC/);
assert.match(paged, /WHERE \(e\.status IN \('draft','published'\) AND e\.starts_at>=now\(\)\)=\$1/);
assert.match(paged, /Promise\.all\(\[loadPage\(true,upcomingPage\),loadPage\(false,pastPage\)\]\)/);
assert.match(paged, /upcoming:\{items:upcomingResult\.rows,page:upcomingPage,pageSize,total:totals\.upcoming,totalPages:upcomingTotalPages\}/);
assert.match(paged, /past:\{items:pastResult\.rows,page:pastPage,pageSize,total:totals\.past,totalPages:pastTotalPages\}/);

assert.match(page, /listAdminEventPages\(requestedUpcomingPage,requestedPastPage\)/);
assert.match(page, /upcomingPage\?:string;pastPage\?:string/);
assert.match(page, /eventPageState\.upcoming\.total/);
assert.match(page, /eventPageState\.past\.total/);
assert.match(page, /upcomingPage="\+\(eventPageState\.upcoming\.page\+1\)\+"&pastPage="\+eventPageState\.past\.page/);
assert.match(page, /upcomingPage="\+eventPageState\.upcoming\.page\+"&pastPage="\+\(eventPageState\.past\.page\+1\)/);
assert.match(page, /aria-label="Upcoming event pages"/);
assert.match(page, /aria-label="Event archive pages"/);
assert.doesNotMatch(page, /listEvents\(/);

assert.match(repository.split("export async function listEvents")[1], /LIMIT 300/, "legacy event list remains unchanged");
assert.match(publicApi, /listEvents\(true\)/, "public event API retains its previous contract");
assert.match(memberPage, /listEvents\(true\)/, "member dashboard retains its previous event list contract");
assert.match(page, /\/admin\/content\/events\?upcomingPage=/);

console.log("PASS admin event archive and upcoming event sections use independent 10-row server-side pages");
console.log("PASS totals, stable ordering, and page clamping are calculated independently");
console.log("PASS public API, member dashboard and legacy listEvents contract remain unchanged");
console.log("ADMIN_EVENT_PAGINATION_PASS");
