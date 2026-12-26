import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, workspace] = await Promise.all([
  read("../src/modules/communication/infrastructure/repository.ts"),
  read("../src/app/admin/communication/page.tsx"),
  read("../src/app/admin/communication/CommunicationWorkspace.tsx"),
]);

const paged = repository.split("export async function listEmailCampaignsPage")[1]?.split("export async function listEmailCampaigns()")[0] ?? "";
assert.ok(paged, "dedicated campaign history pagination query exists");
assert.match(paged, /pageSize=25/);
assert.match(paged, /Math\.min\(100,Math\.max\(1,Math\.floor\(pageSize\)\|\|25\)\)/);
assert.match(paged, /SELECT count\(\*\)::int AS total FROM app\.email_campaigns/);
assert.match(paged, /GROUP BY c\.id ORDER BY c\.created_at DESC,c\.id DESC LIMIT \$1 OFFSET \$2/);
assert.match(paged, /min\(r\.attempted_at\) AS started_at/);
assert.match(paged, /delivered_count/);
assert.match(paged, /uncertain_count/);
assert.match(paged, /failed_count/);
assert.match(paged, /attempt_count/);
assert.match(paged, /Number\.isInteger|Math\.floor\(requestedPage\)/);
assert.match(paged, /return \{items:result\.rows,total,page,pageSize:size,totalPages\}/);

const legacy = repository.split("export async function listEmailCampaigns()")[1]?.split("export async function getCommunicationAnalytics")[0] ?? "";
assert.match(legacy, /LIMIT 100/, "legacy campaign list contract remains unchanged");

assert.match(page, /hasPermission\(session\.user\.id, "email_campaigns", \["read"\]\)/);
assert.match(page, /canEmail \? listEmailCampaignsPage\(requestedCampaignPage, 25\) : null/);
assert.match(page, /campaignPageParam/);
assert.match(page, /tabParam === "email"/);
assert.match(page, /campaignPage=\{campaignPage\}/);
assert.match(page, /initialTab=\{initialTab\}/);

assert.match(workspace, /campaignPage:CampaignPage\|null/);
assert.match(workspace, /initialTab:string/);
assert.match(workspace, /useState\(initialTab==="email"\?"email":"announcements"\)/);
assert.match(workspace, /aria-label=\{t\("Kurasa za kampeni","Campaign pages"\)\}/);
assert.match(workspace, /campaignPage\.page>1/);
assert.match(workspace, /campaignPage\.page<campaignPage\.totalPages/);
assert.match(workspace, /campaignPage\.total/);
assert.match(workspace, /tab=email&page=/);
assert.match(workspace, /campaignPage=\$\{campaignPage\.page-1\}/);
assert.match(workspace, /campaignPage=\$\{campaignPage\.page\+1\}/);
assert.match(workspace, /sendCampaign\(c\.id\)/);
assert.match(workspace, /CampaignDraftEditor campaign=\{c\}/);
assert.match(workspace, /UncertainCampaignRetry campaignId=\{c\.id\}/);
assert.match(workspace, /EMAIL_CAMPAIGNS_ENABLED/);

console.log("PASS email campaign history uses independent bounded database pages and full campaign counts");
console.log("PASS delivery metrics remain aggregated per campaign with deterministic ordering");
console.log("PASS read permission, bilingual page navigation and selected tab are preserved");
console.log("PASS draft editing, sending safeguards and uncertain-delivery retry remain wired");
console.log("PASS legacy listEmailCampaigns contract remains unchanged");
console.log("ADMIN_EMAIL_CAMPAIGN_PAGINATION_PASS");
