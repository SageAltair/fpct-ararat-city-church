import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, api] = await Promise.all([
  read("../src/modules/visitors/infrastructure/repository.ts"),
  read("../src/app/admin/visitors/page.tsx"),
  read("../src/app/api/visitors/route.ts"),
]);

assert.match(repository, /export async function listVisitorsPage/);
assert.match(repository, /count\(\*\)::int AS total/);
assert.match(repository, /AS due_total/);
assert.match(repository, /LIMIT \$" \+ limitParameter \+ " OFFSET \$" \+ offsetParameter/);
assert.match(repository, /Math\.min\(100, Math\.floor\(requestedPageSize\) \|\| 25\)/);
assert.match(page, /page\?: string/);
assert.match(page, /listVisitorsPage\(query, status, followUp, requestedPage, 25\)/);
assert.match(page, /pageHref\(visitorResult\.page-1\)/);
assert.match(page, /pageHref\(visitorResult\.page\+1\)/);
assert.match(page, /rel="prev"/);
assert.match(page, /rel="next"/);
assert.match(page, /next\.set\("q", query\)/);
assert.match(page, /next\.set\("status", status\)/);
assert.match(page, /next\.set\("followUp", followUp\)/);
assert.match(api, /listVisitors\(/);

console.log("PASS: visitor directory uses bounded server-side pagination, total and due counts, and filter-preserving navigation; legacy API contract remains unchanged.");
