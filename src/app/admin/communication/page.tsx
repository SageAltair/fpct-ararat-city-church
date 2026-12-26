import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermission, hasPermission } from "@/lib/auth/guards";
import { listAnnouncementsPage, listEmailCampaignsPage, getCommunicationAnalytics, getEligibleEmailRecipientCount } from "@/modules/communication/infrastructure/repository";
import { listAnnouncementTargetMinistries, listMemberAnnouncements } from "@/modules/communication/infrastructure/announcement-targeting";
import CommunicationWorkspace from "./CommunicationWorkspace";
import AdminText from "@/app/admin/AdminText";
import { emailCampaignsEnabled } from "@/lib/email/resend";

export const runtime = "nodejs";

type PageProps = { searchParams: Promise<{ page?: string; campaignPage?: string; tab?: string }> };

export default async function CommunicationPage({ searchParams }: PageProps) {
  const [{ page: pageParam, campaignPage: campaignPageParam, tab: tabParam }, session] = await Promise.all([searchParams, requirePermission("dashboard", ["read"])]);
  const requestedPage = Number.parseInt(pageParam ?? "1", 10);
  const requestedCampaignPage = Number.parseInt(campaignPageParam ?? "1", 10);
  const initialTab = tabParam === "email" ? "email" : "announcements";
  const [canRead, canCreate, canPublish, canEmail, canQueue, canRetryUncertainPermission, canReports] = await Promise.all([
    hasPermission(session.user.id, "announcements", ["read"]),
    hasPermission(session.user.id, "announcements", ["create"]),
    hasPermission(session.user.id, "announcements", ["publish"]),
    hasPermission(session.user.id, "email_campaigns", ["read"]),
    hasPermission(session.user.id, "email_campaigns", ["queue"]),
    hasPermission(session.user.id, "email_campaigns", ["retry_uncertain"]),
    hasPermission(session.user.id, "reports", ["read"]),
  ]);
  const canSend = canQueue && emailCampaignsEnabled();
  const canRetryUncertain = canRetryUncertainPermission && emailCampaignsEnabled();
  if (!canRead && !canEmail && !canReports) redirect("/admin");

  const [announcementResult, campaignResult, analytics, eligibleEmailRecipients, ministries] = await Promise.all([
    canRead ? (canCreate ? listAnnouncementsPage(true, requestedPage, 25) : listMemberAnnouncements(session.user.id)) : null,
    canEmail ? listEmailCampaignsPage(requestedCampaignPage, 25) : null,
    canReports ? getCommunicationAnalytics() : null,
    canEmail ? getEligibleEmailRecipientCount() : 0,
    canCreate ? listAnnouncementTargetMinistries() : [],
  ]);
  const announcements = Array.isArray(announcementResult) ? announcementResult : announcementResult?.items ?? [];
  const campaigns = campaignResult?.items ?? [];
  const campaignPage = campaignResult ? { page: campaignResult.page, totalPages: campaignResult.totalPages, total: campaignResult.total } : null;
  const announcementPage = announcementResult && !Array.isArray(announcementResult) ? {
    page: announcementResult.page,
    totalPages: announcementResult.totalPages,
    total: announcementResult.total,
  } : null;

  return (
    <main className="min-h-screen bg-[var(--fpct-admin-workspace-page)] px-5 py-10 text-[var(--fpct-admin-workspace-text)] sm:px-8">
      <div className="mx-auto max-w-7xl">
        <Link href="/admin" className="text-xs text-[var(--fpct-admin-workspace-back-link)]"><AdminText sw="Eneo la kazi la kanisa" en="Church workspace" /></Link>
        <p className="mt-7 text-[10px] font-bold uppercase tracking-[.22em] text-[var(--fpct-admin-workspace-accent)]"><AdminText sw="Mawasiliano na takwimu" en="Communication and insight" /></p>
        <h1 className="mt-2 font-serif text-5xl"><AdminText sw="Mawasiliano ya kanisa" en="Church communication" /></h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--fpct-ministry-muted)]"><AdminText sw="Chapisha taarifa za kanisa, andaa mawasiliano ya barua pepe na elewa ushiriki katika kanisa." en="Publish church updates, prepare email communication and understand participation across the church." /></p>
        <CommunicationWorkspace announcements={announcements} announcementPage={announcementPage} campaigns={campaigns} campaignPage={campaignPage} initialTab={initialTab} canCreate={canCreate} canPublish={canPublish} canEmail={canEmail} canSend={canSend} canRetryUncertain={canRetryUncertain} eligibleEmailRecipients={eligibleEmailRecipients} analytics={analytics} ministries={ministries} />
      </div>
    </main>
  );
}
