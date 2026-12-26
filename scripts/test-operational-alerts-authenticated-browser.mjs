import { config } from "dotenv";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
config({ path: ".env.local" });

const appUrl = new URL(process.env.DATABASE_URL ?? "");
const migrationUrl = new URL(process.env.DATABASE_MIGRATION_URL ?? "");
const localHosts = new Set(["127.0.0.1", "::1", "localhost"]);
for (const [label, url, role] of [
  ["app", appUrl, "fpct_local_app"],
  ["migration", migrationUrl, "fpct_local_migrator"],
]) {
  if (!localHosts.has(url.hostname) || url.pathname !== "/fpct_ararat_city_church_local" || decodeURIComponent(url.username) !== role) {
    throw new Error(`Refusing authenticated browser QA: ${label} connection is not the approved local database role.`);
  }
}

const baseUrl = "http://localhost:3000";
const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const cleanupPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { planOperationalAlert } = await import("../src/lib/observability/operational-alerts.ts");
const { recordOperationalAlert } = await import("../src/lib/observability/operational-alert-repository.ts");

const ctx = await auth.$context;
const createdUsers = [];
let incident = null;
let incidentPlan = null;
let browserTargetId = null;
let ws = null;
let cleanupFailures = [];

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createQaAccount(role) {
  const suffix = randomUUID();
  const email = `qa-${role}-${suffix}@example.test`;
  const password = randomBytes(36).toString("base64url") + "Aa1!";
  const user = await ctx.internalAdapter.createUser({
    name: `Temporary local QA ${role}`,
    email,
    emailVerified: true,
    role,
  });
  createdUsers.push(user.id);
  await appPool.query('UPDATE public."user" SET role=$1 WHERE id=$2', [role, user.id]);
  await ctx.internalAdapter.createAccount({
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: await ctx.password.hash(password),
  });
  return { user, email, password };
}

async function signIn(email, password, expectedRole) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(`Local Better Auth sign-in failed: HTTP ${response.status}.`);
  const cookies = response.headers.getSetCookie();
  const sessionCookie = cookies.find((value) => value.startsWith("better-auth.session_token="));
  if (!sessionCookie) throw new Error("Better Auth did not issue the expected local session cookie.");
  const cookiePair = sessionCookie.split(";", 1)[0];
  const sessionResponse = await fetch(`${baseUrl}/api/auth/get-session`, {
    headers: { cookie: cookiePair, origin: baseUrl },
  });
  if (!sessionResponse.ok) throw new Error(`Session verification failed: HTTP ${sessionResponse.status}.`);
  const session = await sessionResponse.json();
  if (session?.user?.role !== expectedRole) throw new Error(`Expected ${expectedRole} session; received ${session?.user?.role ?? "none"}.`);
  return { cookiePair, userId: session.user.id };
}

async function cdpSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++cdpSequence;
    cdpPending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

let cdpSequence = 0;
const cdpPending = new Map();
async function cdpEvaluate(expression) {
  const result = await cdpSend("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails || result.result?.subtype === "error") {
    throw new Error(result.result?.description ?? result.exceptionDetails?.text ?? "Browser evaluation failed.");
  }
  return result.result?.value;
}

try {
  const dbIdentity = await appPool.query("SELECT current_database() AS db, current_user AS role");
  if (dbIdentity.rows[0].db !== "fpct_ararat_city_church_local" || dbIdentity.rows[0].role !== "fpct_local_app") {
    throw new Error("Application connection identity changed; refusing to continue.");
  }

  const candidates = [
    ["health_check_failed", "media_storage", "critical"],
    ["media_storage_failed", "upload", "error"],
    ["scheduled_job_failed", "monthly_church_reports", "error"],
    ["email_webhook_failed", "database_connect", "error"],
    ["email_campaign_delivery_failed", "recipient_attempt", "error"],
  ];
  const existing = await appPool.query("SELECT deduplication_key FROM app.operational_alert_incidents");
  const existingKeys = new Set(existing.rows.map((row) => row.deduplication_key));
  for (const [event, operation, severity] of candidates) {
    const eventRecord = {
      schemaVersion: 1,
      timestamp: new Date().toISOString(),
      service: "fpct-ararat-city-church",
      severity,
      event,
      operation,
    };
    const planned = planOperationalAlert(eventRecord);
    if (!existingKeys.has(planned.deduplicationKey)) {
      incidentPlan = planned;
      break;
    }
  }
  if (!incidentPlan) throw new Error("No unused allowlisted incident identity is available for a clean local QA fixture.");

  const inserted = await recordOperationalAlert(appPool, incidentPlan);
  incident = { id: inserted.id, key: incidentPlan.deduplicationKey, operation: incidentPlan.operation };

  const superAdminAccount = await createQaAccount("super_admin");
  const memberAccount = await createQaAccount("member");
  const superAdminSession = await signIn(superAdminAccount.email, superAdminAccount.password, "super_admin");
  const memberSession = await signIn(memberAccount.email, memberAccount.password, "member");

  const denied = await fetch(`${baseUrl}/api/admin/operational-alerts/${incident.id}/resolve`, {
    method: "POST",
    headers: { cookie: memberSession.cookiePair, origin: baseUrl, "content-type": "application/json" },
    body: "{}",
  });
  if (denied.status !== 403) throw new Error(`Member resolution must be denied with HTTP 403; received ${denied.status}.`);

  const targetResponse = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(baseUrl + "/admin/operations/alerts"), { method: "PUT" });
  if (!targetResponse.ok) throw new Error("Local headless browser DevTools endpoint is unavailable.");
  const target = await targetResponse.json();
  browserTargetId = target.id;
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !cdpPending.has(message.id)) return;
    const pending = cdpPending.get(message.id);
    cdpPending.delete(message.id);
    if (message.error) pending.reject(new Error(message.error.message));
    else pending.resolve(message.result);
  };

  await cdpSend("Page.enable");
  await cdpSend("Runtime.enable");
  await cdpSend("Network.enable");
  const cookieValue = superAdminSession.cookiePair.slice("better-auth.session_token=".length);
  const cookieResult = await cdpSend("Network.setCookie", {
    name: "better-auth.session_token",
    value: cookieValue,
    url: baseUrl,
    httpOnly: true,
    secure: false,
    sameSite: "Lax",
  });
  if (!cookieResult.success) throw new Error("Could not set the temporary local QA browser session cookie.");

  await cdpSend("Page.navigate", { url: baseUrl + "/admin/operations/alerts" });
  await delay(3000);
  const initialPage = await cdpEvaluate("({path:location.pathname,body:document.body.innerText,buttons:Array.from(document.querySelectorAll('button')).map(b=>b.innerText.trim())})");
  if (initialPage.path !== "/admin/operations/alerts" || !initialPage.body.includes("Operational incidents") && !initialPage.body.includes("Matukio ya kiutendaji")) {
    throw new Error("Super-admin browser session did not render the operational incident console.");
  }
  const action = await cdpEvaluate(`(() => {
    const card = Array.from(document.querySelectorAll('article')).find(node => node.innerText.includes(${JSON.stringify(incident.key)}));
    if (!card) return { found: false };
    const button = Array.from(card.querySelectorAll('button')).find(node => /Resolve incident|Tatua tukio/i.test(node.innerText));
    if (!button) return { found: true, button: false };
    window.confirm = () => true;
    button.click();
    return { found: true, button: true };
  })()`);
  if (!action.found || !action.button) throw new Error("The synthetic incident's visible Resolve incident control was not found.");
  let persistedStatus = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const state = await appPool.query("SELECT status FROM app.operational_alert_incidents WHERE id=$1", [incident.id]);
    persistedStatus = state.rows[0]?.status ?? null;
    if (persistedStatus === "resolved") break;
    await delay(250);
  }
  if (persistedStatus !== "resolved") {
    const pageState = await cdpEvaluate("document.body.innerText");
    throw new Error("The visible Resolve incident action did not persist a resolved status. Page: " + pageState.slice(0, 700));
  }

  const resolvedLink = await cdpEvaluate("Array.from(document.querySelectorAll('a')).find(a=>['Resolved','Zilizotatuliwa'].includes(a.innerText.trim()))?.href ?? null");
  if (!resolvedLink) throw new Error("Resolved filter link was not rendered.");
  await cdpSend("Page.navigate", { url: resolvedLink });
  let resolvedPage = { path: "", body: "" };
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await delay(250);
    resolvedPage = await cdpEvaluate("({path:location.pathname,body:document.body?.innerText ?? ''})");
    if (resolvedPage.body.includes(incident.operation.replaceAll("_", " "))) break;
  }
  if (!resolvedPage.body.includes(incident.operation.replaceAll("_", " "))) {
    throw new Error("The resolved incident is not visible in the browser's Resolved filter. Page: " + resolvedPage.body.slice(0, 500));
  }

  const audit = await cleanupPool.query(
    "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND action='operational_alert.resolved' AND resource_id=$2",
    [superAdminSession.userId, incident.id],
  );
  if (audit.rows[0].count !== 1) throw new Error("Expected exactly one browser-generated operational_alert.resolved audit event.");
  const stored = await cleanupPool.query(
    "SELECT status, resolved_at FROM app.operational_alert_incidents WHERE id=$1",
    [incident.id],
  );
  if (stored.rows[0]?.status !== "resolved" || !stored.rows[0]?.resolved_at) {
    throw new Error("Incident resolution was not persisted.");
  }

  console.log("SUPER_ADMIN_BROWSER_RESOLUTION_PASS");
  console.log("MEMBER_ROLE_403_PASS");
  console.log("RESOLUTION_AUDIT_PERSISTENCE_PASS");
  console.log("BROWSER_VISIBLE_RESOLVED_FILTER_PASS");
} catch (error) {
  console.error("AUTHENTICATED_ALERT_QA_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (ws) {
    try { await cdpSend("Network.clearBrowserCookies"); } catch {}
    try { ws.close(); } catch {}
  }
  if (browserTargetId) {
    try { await fetch(`http://127.0.0.1:9222/json/close/${browserTargetId}`); } catch {}
  }
  if (incident) {
    try {
      await cleanupPool.query(
        "DELETE FROM app.audit_log WHERE resource='operational_alert' AND resource_id=$1 AND action='operational_alert.resolved' AND actor_user_id=ANY($2::text[])",
        [incident.id, createdUsers],
      );
      const removedIncident = await cleanupPool.query(
        "DELETE FROM app.operational_alert_incidents WHERE id=$1 AND deduplication_key=$2 RETURNING id",
        [incident.id, incident.key],
      );
      if (removedIncident.rowCount !== 1) throw new Error("Synthetic incident cleanup did not remove exactly one row.");
    } catch (error) {
      cleanupFailures.push("incident cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  for (const userId of createdUsers.reverse()) {
    try { await ctx.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary user cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (createdUsers.length) {
    try {
      const leftovers = await cleanupPool.query(
        'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users, (SELECT count(*) FROM public."account" WHERE "userId"=ANY($1::text[]))::int AS accounts, (SELECT count(*) FROM public."session" WHERE "userId"=ANY($1::text[]))::int AS sessions',
        [createdUsers],
      );
      if (leftovers.rows[0].users || leftovers.rows[0].accounts || leftovers.rows[0].sessions) {
        cleanupFailures.push("temporary account cleanup left database records: " + JSON.stringify(leftovers.rows[0]));
      }
    } catch (error) {
      cleanupFailures.push("temporary account cleanup verification: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  await appPool.end();
  await cleanupPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("QA_CLEANUP_FAILURE:", cleanupFailures.join("; "));
    process.exitCode = 1;
  } else {
    console.log("QA_CLEANUP_PASS: temporary users, sessions, incident and synthetic audit record cleaned up");
  }
}
