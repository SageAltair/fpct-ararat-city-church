import nodemailer from "nodemailer";
import { isEmailUnsubscribeConfigured } from "./unsubscribe";

type SendResult = { id: string };
export type EmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  headers?: Record<string, string>;
};
export type EmailProvider = "smtp" | "resend";

function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.EMAIL_FROM);
}
function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Explicit EMAIL_PROVIDER wins; the fallback preserves local SMTP-first behavior. */
export function getSelectedEmailProvider(
  preference = process.env.EMAIL_PROVIDER,
  smtpReady = smtpConfigured(),
): EmailProvider | null {
  const value = preference?.trim().toLowerCase();
  if (!value) return smtpReady ? "smtp" : "resend";
  if (value === "smtp" || value === "resend") return value;
  return null;
}

export function emailDeliveryConfigured() {
  const provider = getSelectedEmailProvider();
  if (provider === "smtp") return smtpConfigured();
  if (provider === "resend") return resendConfigured();
  return false;
}

/** Campaign sends stay disabled until webhook tracking, unsubscribe and consent checks are verified. */
export function emailCampaignsEnabled(
  flag = process.env.EMAIL_CAMPAIGNS_ENABLED,
  providerConfigured = emailDeliveryConfigured(),
  unsubscribeConfigured = isEmailUnsubscribeConfigured(),
  webhookConfigured = getSelectedEmailProvider() !== "resend" || Boolean(process.env.RESEND_WEBHOOK_SECRET),
) {
  return flag === "true" && providerConfigured && unsubscribeConfigured && webhookConfigured;
}

/** SMTP has no idempotency contract; Resend requests use the supplied key. */
export function emailDeliverySupportsIdempotency() {
  return getSelectedEmailProvider() === "resend" && resendConfigured();
}

export async function sendChurchEmail(input: EmailInput): Promise<SendResult> {
  const provider = getSelectedEmailProvider();
  if (!provider) throw new Error("EMAIL_PROVIDER must be either smtp or resend.");
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("Email delivery is not configured. Set EMAIL_FROM.");

  if (provider === "smtp") {
    if (!smtpConfigured()) throw new Error("SMTP is selected but SMTP_HOST, SMTP_USER, SMTP_PASS, or EMAIL_FROM is missing.");
    const port = Number(process.env.SMTP_PORT ?? 465);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("SMTP_PORT must be a valid TCP port.");
    }
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE.toLowerCase() === "true"
        : port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS?.replace(/\s/g, ""),
      },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    const result = await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      headers: input.headers,
    });
    if (!result.messageId) throw new Error("SMTP server returned no message ID.");
    return { id: result.messageId };
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("Resend is selected but RESEND_API_KEY is missing.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
    },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text, headers: input.headers }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "Email provider rejected the request.");
  if (typeof data.id !== "string") throw new Error("Email provider did not return a message ID.");
  return { id: data.id };
}

export function escapeEmailHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
}
