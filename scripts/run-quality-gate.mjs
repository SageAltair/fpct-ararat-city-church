import { spawnSync } from "node:child_process";

const checks = [
  ["lint:source", "Lint all application and script source"],
  ["typecheck", "TypeScript typecheck"],
  ["test:workflow-toolchain", "CI workflow toolchain contract"],
  ["test:public-encoding", "Public UTF-8 and encoding contract"],
  ["test:public-locale", "Public locale routing contract"],
  ["test:public-responsive", "Public responsive/accessibility contract"],
  ["test:public-visitor", "Public visitor journey contract"],
  ["test:public-resource-rights", "Public resource rights gate"],
  ["test:media-rights-policy", "Media publishing rights policy"],
  ["test:public-api-abuse-policy", "Public API abuse policy"],
  ["test:public-api-body-limit", "Public API request body limits"],
  ["test:cron-auth", "Scheduled job authentication"],
  ["test:cron-config", "Scheduled job configuration"],
  ["test:cron-idempotency", "Scheduled job idempotency"],
  ["test:email-unsubscribe", "Email unsubscribe security"],
  ["test:resend-webhook", "Resend webhook signature and schema"],
  ["test:public-contrast", "Public theme contrast tokens"],
  ["test:page-states", "Localized not-found and error recovery states"],
  ["test:visitor-pagination", "Visitor directory pagination and filter contract"],
  ["test:media-pagination", "Media library pagination and public-count contract"],
  ["test:sermon-pagination", "Publication library pagination and published-count contract"],
  ["test:attendance-pagination", "Attendance session pagination and search contract"],
  ["test:member-service-request-pagination", "Member-owned service request pagination and privacy contract"],
  ["test:member-attendance-pagination", "Member-owned attendance history pagination and privacy contract"],
  ["test:member-prayer-pagination", "Member-owned prayer request history pagination and privacy contract"],
  ["test:member-event-pagination", "Member-owned upcoming events and registration history pagination contract"],
  ["test:member-notification-pagination", "Member-owned notification filters and pagination contract"],
  ["test:member-announcement-pagination", "Member-owned announcement pagination and recipient-scope contract"],
  ["test:admin-responsive-views", "Admin responsive card/list and desktop presentation contract"],
  ["test:admin-event-pagination", "Admin event archive and upcoming event pagination contract"],
  ["test:admin-semantic-tokens", "Admin dashboard semantic color tokens"],
  ["test:announcement-pagination", "Admin announcement history pagination and permission contract"],
  ["test:admin-email-campaign-pagination", "Admin email campaign history pagination and delivery workflow contract"],
  ["test:ministry-activity-pagination", "Ministry activity history pagination contract"],
  ["test:ministry-directory-pagination", "Ministry directory search and pagination contract"],
  ["test:pastoral-care-pagination", "Pastoral care and prayer request pagination with confidentiality contract"],
  ["test:ministry-report-pagination", "Ministry report reviewer queue pagination and permission contract"],
  ["test:admin-service-request-pagination", "Admin service request queue pagination and confidentiality contract"],
  ["test:audit-visitor-pagination-boundaries", "Audit history page clamping and visitor follow-up ordering contract"],
  ["test:security-headers", "HTTP security header policy"],
  ["test:security-csp", "Nonce-based report-only CSP policy contract"],
  ["test:operational-events", "Privacy-safe operational event logging contract"],
  ["test:health-checks", "Database and media dependency health failure handling"],
  ["test:operational-alerts", "Provider-neutral operational alert routing and deduplication contract"],
  ["test:operational-alerts:ui", "Super-admin operational incident history and resolution controls"],
  ["test:migration-checksum", "Migration checksum integrity"],
  ["test:authorization", "Role and route authorization matrix"],
  ["test:member-audit-policy", "Member and media audit policy"],
  ["build", "Optimized Next.js production build"],
];

const pnpmExecutable = process.env.npm_execpath;
const useNodeForPnpm = Boolean(pnpmExecutable && /\.(?:c?js)$/i.test(pnpmExecutable));
const command = pnpmExecutable
  ? (useNodeForPnpm ? process.execPath : pnpmExecutable)
  : (process.platform === "win32" ? "pnpm.cmd" : "pnpm");

for (const [task, description] of checks) {
  console.log("\n=== " + description + " (" + task + ") ===");
  const args = useNodeForPnpm ? [pnpmExecutable, "run", task] : ["run", task];
  const result = spawnSync(command, args, { stdio: "inherit", shell: false, env: process.env });
  if (result.error) {
    console.error("QUALITY_GATE_ERROR: " + task + ": " + result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error("QUALITY_GATE_FAIL: " + task + " exited with status " + (result.status ?? "unknown"));
    process.exit(result.status ?? 1);
  }
}

console.log("\nQUALITY_GATE_PASS: " + checks.length + " checks completed.\n");
