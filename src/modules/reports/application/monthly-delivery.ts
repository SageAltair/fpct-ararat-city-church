import { databasePool } from "@/lib/auth";
import { sendChurchEmail, escapeEmailHtml } from "@/lib/email/resend";
import { getChurchReports, type ReportRange } from "../infrastructure/repository";

const TIME_ZONE = "Africa/Dar_es_Salaam";
type Period = ReportRange;

function dateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const value = (key: string) => parts.find((part) => part.type === key)?.value ?? "";
  return { year: Number(value("year")), month: Number(value("month")), day: Number(value("day")) };
}
export function previousMonthPeriod(now = new Date()): Period {
  const { year, month } = dateParts(now);
  const first = new Date(Date.UTC(year, month - 2, 1));
  const last = new Date(Date.UTC(year, month - 1, 0));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return { from: iso(first), to: iso(last) };
}
function monthLabel(period: Period) {
  return new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(period.from + "T12:00:00Z"));
}
function money(value: unknown) {
  return new Intl.NumberFormat("en-TZ", { style: "currency", currency: "TZS", maximumFractionDigits: 0 }).format(Number(value ?? 0));
}
function number(value: unknown) {
  return new Intl.NumberFormat("en-TZ").format(Number(value ?? 0));
}
function tableRows(rows: Array<[string, unknown]>) {
  return rows.map(([label, value]) => `<tr><td style="padding:10px;border-bottom:1px solid #e8ece8;color:#526057">${escapeEmailHtml(label)}</td><td style="padding:10px;border-bottom:1px solid #e8ece8;text-align:right;font-weight:700;color:#20372a">${escapeEmailHtml(String(value))}</td></tr>`).join("");
}
function emailShell(title: string, period: Period, content: string) {
  const label = monthLabel(period);
  const html = `<div style="background:#f4f6f2;padding:28px 12px;font-family:Arial,sans-serif;color:#263b30"><div style="max-width:640px;margin:auto;background:#fff;border:1px solid #e1e7df;border-radius:12px;overflow:hidden"><div style="background:#20372a;padding:24px 28px;color:#fff"><div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#c8d3c7">FPCT Ararat City Church · Singida</div><h1 style="font-size:23px;margin:12px 0 4px">${escapeEmailHtml(title)}</h1><div style="font-size:13px;color:#d5dfd4">${escapeEmailHtml(label)} report</div></div><div style="padding:24px 28px">${content}<p style="font-size:11px;line-height:1.6;color:#7b857d;margin-top:24px">Confidential church leadership communication. Figures reflect records entered in the church system for the reporting period. This message contains summary information only.</p></div></div></div>`;
  const text = `FPCT Ararat City Church · Singida\n${title}\n${label} report\n\n` + content.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return { html, text };
}
async function claimDelivery(key: string, period: Period, type: "leadership" | "ministry", email: string, ministryId: string | null) {
  const result = await databasePool.query(`INSERT INTO app.report_delivery_log(delivery_key,period_start,period_end,report_type,recipient_email,ministry_id,status,attempt_count)
    VALUES($1,$2::date,$3::date,$4,$5,$6,'pending',1)
    ON CONFLICT(delivery_key) DO UPDATE SET status='pending',error_message=NULL,attempt_count=app.report_delivery_log.attempt_count+1,updated_at=now()
    WHERE app.report_delivery_log.status='failed' OR (app.report_delivery_log.status='pending' AND app.report_delivery_log.updated_at<now()-interval '30 minutes')
    RETURNING id`, [key, period.from, period.to, type, email, ministryId]);
  return result.rows[0]?.id as string | undefined;
}
async function deliver(key: string, period: Period, type: "leadership" | "ministry", email: string, ministryId: string | null, subject: string, content: string, dryRun: boolean) {
  if (dryRun) return "skipped" as const;
  const id = await claimDelivery(key, period, type, email, ministryId);
  if (!id) return "skipped" as const;
  try {
    const body = emailShell(subject, period, content);
    const sent = await sendChurchEmail({ to: email, subject: `FPCT ACC | ${monthLabel(period)} | ${subject}`, ...body, idempotencyKey: key });
    await databasePool.query("UPDATE app.report_delivery_log SET status='sent',provider_message_id=$2,sent_at=now(),updated_at=now(),error_message=NULL WHERE id=$1", [id, sent.id]);
    return "sent" as const;
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : "Unknown email delivery error";
    await databasePool.query("UPDATE app.report_delivery_log SET status='failed',error_message=$2,updated_at=now() WHERE id=$1", [id, message]);
    return "failed" as const;
  }
}

export async function sendMonthlyChurchReports(period = previousMonthPeriod(), options: { dryRun?: boolean } = {}) {
  const dryRun = options.dryRun ?? false;
  if (period.from > period.to || !/^\d{4}-\d{2}-\d{2}$/.test(period.from) || !/^\d{4}-\d{2}-\d{2}$/.test(period.to)) throw new Error("Invalid monthly report period.");
  const leadershipResult = await databasePool.query("SELECT recipient_email FROM app.report_email_recipients WHERE is_active=true ORDER BY recipient_email");
  const leadershipEmails = [...new Set(leadershipResult.rows.map((row) => String(row.recipient_email).trim().toLowerCase()))];
  const periodKey = period.from.replaceAll("-", "");
  const results = { period, dryRun, leadershipRecipients: leadershipEmails.length, ministryRecipients: 0, leadership: { sent: 0, failed: 0, skipped: 0 }, ministries: { sent: 0, failed: 0, skipped: 0 }, noLeadershipRecipients: leadershipEmails.length === 0 };

  const [report, ministryRows, ministryLeaders] = await Promise.all([
    getChurchReports(period, { members: true, attendance: true, visitors: true, ministries: true, finance: true }),
    databasePool.query(`SELECT m.id,m.name,coalesce(a.active_members,0)::int AS active_members,
      coalesce(x.completed_activities,0)::int AS completed_activities,coalesce(x.activity_attendance,0)::int AS activity_attendance
      FROM app.ministries m
      LEFT JOIN LATERAL (SELECT count(DISTINCT assignment.member_id)::int AS active_members FROM app.ministry_assignments assignment JOIN app.members member ON member.id=assignment.member_id AND member.deleted_at IS NULL AND member.membership_status='active' WHERE assignment.ministry_id=m.id AND assignment.status='active') a ON true
      LEFT JOIN LATERAL (SELECT count(*)::int AS completed_activities,
        coalesce(sum(CASE WHEN s.session_count=0 THEN ma.attendance_count ELSE s.checkins END),0)::int AS activity_attendance
        FROM app.ministry_activities ma
        LEFT JOIN LATERAL (SELECT count(*)::int AS session_count,count(*) FILTER(WHERE status<>'cancelled')::int AS checkins FROM app.attendance_sessions WHERE ministry_activity_id=ma.id) s ON true
        WHERE ma.ministry_id=m.id AND ma.activity_date BETWEEN $1::date AND $2::date AND ma.status='completed') x ON true
      WHERE m.status='active' ORDER BY m.name`, [period.from, period.to]),
    databasePool.query(`SELECT DISTINCT lower(u.email) AS email,m.id AS ministry_id,m.name AS ministry_name
      FROM app.ministry_assignments a JOIN app.ministries m ON m.id=a.ministry_id
      JOIN app.members p ON p.id=a.member_id JOIN public."user" u ON u.id=p.auth_user_id
      WHERE a.status='active' AND a.assignment_role IN ('leader','assistant_leader')
      AND m.status='active' AND p.deleted_at IS NULL AND p.membership_status='active'
      AND p.email_communications_consent=true AND p.email_consent_at IS NOT NULL
      AND p.email IS NOT NULL AND u."emailVerified"=true AND lower(u.email)=lower(p.email)
      ORDER BY lower(u.email),m.name`),
  ]);

  if (leadershipEmails.length) {
    const totals = [
      ["Active members", number(report.membership.active)],
      ["New members", number(report.membership.joined_in_period)],
      ["Attendance check-ins", number(report.attendance.checkins)],
      ["Unique members attending", number(report.attendance.unique_members)],
      ["Visitors recorded", number(report.visitors.total)],
      ["Visitors connected", number(report.visitors.converted)],
      ["Overdue visitor follow-ups", number(report.visitors.overdue)],
      ["Active ministries", number(report.ministries.filter((item) => item.status === "active").length)],
      ["Net giving", money(report.finance?.totals?.[0]?.net_giving)],
      ["Paid expenses", money((report.finance?.byExpense ?? []).reduce((sum, item) => sum + Number(item.amount), 0))],
    ] as Array<[string, unknown]>;
    const content = `<p style="font-size:14px;line-height:1.6;color:#526057">Monthly overview for FPCT Ararat City Church. Use these indicators to guide prayer, follow-up and ministry planning.</p><table style="width:100%;border-collapse:collapse;font-size:13px">${tableRows(totals)}</table><h2 style="font-size:16px;margin-top:24px">Ministry activity</h2><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th style="text-align:left;padding:8px">Ministry</th><th style="text-align:right;padding:8px">Active members</th><th style="text-align:right;padding:8px">Activities</th><th style="text-align:right;padding:8px">Attendance</th></tr>${ministryRows.rows.map((item) => `<tr><td style="padding:8px;border-top:1px solid #e8ece8">${escapeEmailHtml(item.name)}</td><td style="padding:8px;text-align:right;border-top:1px solid #e8ece8">${number(item.active_members)}</td><td style="padding:8px;text-align:right;border-top:1px solid #e8ece8">${number(item.completed_activities)}</td><td style="padding:8px;text-align:right;border-top:1px solid #e8ece8">${number(item.activity_attendance)}</td></tr>`).join("")}</table>`;
    for (const email of leadershipEmails) {
      const status = await deliver(`leadership:${periodKey}:${email}`, period, "leadership", email, null, "Church leadership report", content, dryRun);
      results.leadership[status]++;
    }
  }

  results.ministryRecipients = ministryLeaders.rows.length;
  const byMinistry = new Map<string, Array<string>>();
  for (const leader of ministryLeaders.rows) {
    const list = byMinistry.get(leader.ministry_id) ?? [];
    list.push(leader.email);
    byMinistry.set(leader.ministry_id, list);
  }
  for (const ministry of ministryRows.rows) {
    const recipients = [...new Set(byMinistry.get(ministry.id) ?? [])];
    if (!recipients.length) continue;
    const content = `<p style="font-size:14px;line-height:1.6;color:#526057">A monthly snapshot of ${escapeEmailHtml(ministry.name)}. Use it to review participation and plan the next month's ministry activities.</p><table style="width:100%;border-collapse:collapse;font-size:13px">${tableRows([
      ["Active assigned members", number(ministry.active_members)],
      ["Completed activities", number(ministry.completed_activities)],
      ["Activity attendance recorded", number(ministry.activity_attendance)],
    ])}</table><p style="font-size:12px;color:#657269;margin-top:18px">Please review any missing activity records and keep ministry reports up to date.</p>`;
    for (const email of recipients) {
      const status = await deliver(`ministry:${periodKey}:${ministry.id}:${email}`, period, "ministry", email, ministry.id, `${ministry.name} ministry report`, content, dryRun);
      results.ministries[status]++;
    }
  }
  return results;
}

export async function getRecentReportDeliveries(limit = 20) {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  return (await databasePool.query(`SELECT id,period_start,period_end,report_type,recipient_email,status,attempt_count,sent_at,error_message,created_at
    FROM app.report_delivery_log ORDER BY created_at DESC LIMIT $1`, [safeLimit])).rows;
}
