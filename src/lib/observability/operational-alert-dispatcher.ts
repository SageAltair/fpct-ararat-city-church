import { databasePool } from "@/lib/auth";
import { escapeEmailHtml, getSelectedEmailProvider, sendChurchEmail } from "@/lib/email/resend";
import {
  claimNextOperationalAlert,
  markOperationalAlertNotified,
  releaseOperationalAlertClaim,
} from "@/lib/observability/operational-alert-repository";

const MAX_ALERTS_PER_RUN = 10;

function requiredRecipient() {
  const recipient = process.env.OPERATIONAL_ALERT_RECIPIENT?.trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error("OPERATIONAL_ALERT_RECIPIENT is missing or invalid.");
  }
  return recipient;
}

function isDefiniteSmtpRejection(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  const responseCode = "responseCode" in error && typeof error.responseCode === "number" ? error.responseCode : 0;
  return responseCode >= 400 && responseCode <= 599 && !["ETIMEDOUT", "ECONNECTION", "ESOCKET", "EPIPE"].includes(code);
}

export async function dispatchOperationalAlerts() {
  if (process.env.EMAIL_PROVIDER?.trim().toLowerCase() !== "smtp" || getSelectedEmailProvider() !== "smtp") {
    throw new Error("Operational alert delivery requires EMAIL_PROVIDER=smtp explicitly.");
  }
  const recipient = requiredRecipient();
  if (!process.env.EMAIL_FROM || !process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error("SMTP operational alert delivery is not fully configured.");
  }

  const summary = { attempted: 0, accepted: 0, failed: 0, deferred: 0 };
  for (let index = 0; index < MAX_ALERTS_PER_RUN; index += 1) {
    const claimClient = await databasePool.connect();
    let claim;
    try {
      await claimClient.query("BEGIN");
      claim = await claimNextOperationalAlert(claimClient);
      await claimClient.query("COMMIT");
    } catch (error) {
      await claimClient.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      claimClient.release();
    }
    if (!claim) break;

    summary.attempted += 1;
    const subject = `[${claim.severity.toUpperCase()}] FPCT Ararat City Church operational alert`;
    const lines = [
      "An operational incident requires attention.",
      "",
      `Severity: ${claim.severity}`,
      `Route: ${claim.route}`,
      `Event: ${claim.event}`,
      `Operation: ${claim.operation}`,
      `First seen: ${claim.firstSeenAt}`,
      `Last seen: ${claim.lastSeenAt}`,
      `Occurrences: ${claim.occurrenceCount}`,
      "",
      "This message contains operational metadata only. It does not contain member records, request content, credentials, or provider payloads.",
    ];
    const text = lines.join("\n");
    const fields = [
      ["Severity", claim.severity], ["Route", claim.route], ["Event", claim.event],
      ["Operation", claim.operation], ["First seen", claim.firstSeenAt],
      ["Last seen", claim.lastSeenAt], ["Occurrences", String(claim.occurrenceCount)],
    ];
    const html = `<main style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#263b30;line-height:1.7"><p style="font-size:12px;letter-spacing:2px;color:#9a7b43">FPCT ARARAT CITY CHURCH | OPERATIONS</p><h1>${escapeEmailHtml(subject)}</h1><p>An operational incident requires attention.</p><dl>${fields.map(([label, value]) => `<dt><strong>${escapeEmailHtml(label)}</strong></dt><dd>${escapeEmailHtml(value)}</dd>`).join("")}</dl><p style="font-size:12px;color:#788277">Operational metadata only. No member records or pastoral-care content are included.</p></main>`;

    try {
      const provider = await sendChurchEmail({ to: recipient, subject, html, text });
      if (!provider.id || !provider.id.trim()) throw new Error("SMTP did not return a provider message ID.");
      const confirmClient = await databasePool.connect();
      try {
        const confirmed = await markOperationalAlertNotified(confirmClient, claim.id, provider.id, 900);
        if (!confirmed) throw new Error("SMTP accepted the alert but the incident notification state could not be confirmed.");
      } finally {
        confirmClient.release();
      }
      summary.accepted += 1;
    } catch (error) {
      summary.failed += 1;
      if (isDefiniteSmtpRejection(error)) {
        const releaseClient = await databasePool.connect();
        try { await releaseOperationalAlertClaim(releaseClient, claim.id); }
        finally { releaseClient.release(); }
      } else {
        // SMTP may have accepted the message before a timeout or connection loss.
        // Retain the 15-minute lease to avoid an immediate duplicate.
        summary.deferred += 1;
      }
      console.error(JSON.stringify({
        event: "operational_alert_delivery_failed",
        operation: "smtp_send",
        service: "fpct-ararat-city-church",
        severity: claim.severity,
        route: claim.route,
        incidentId: claim.id,
      }));
      break;
    }
  }
  return summary;
}
