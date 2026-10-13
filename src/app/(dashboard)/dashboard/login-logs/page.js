import React from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { redirect } from "next/navigation";
import { hasAccess } from "@/lib/permissions";
import { 
  getLoginLogs, 
  getLoginLogStats, 
  getLoginAnalytics,
  getAuditGoogleIntegrationAction 
} from "@/app/actions/loginLogActions";
import LoginLogsClient from "./LoginLogsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Audit & Riwayat Login | SRE Portal",
};

export default async function LoginLogsPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const canReadAudit = 
    session.user.roleName === "SUPER_ADMIN" || 
    session.user.roleName === "ADMIN" || 
    hasAccess(session.user, "audit_logs", "read") || 
    hasAccess(session.user, "users", "read");

  if (!canReadAudit) {
    redirect("/dashboard?error=unauthorized");
  }

  const canDeleteAudit = 
    session.user.roleName === "SUPER_ADMIN" || 
    hasAccess(session.user, "audit_logs", "delete");

  const [initialLogsRes, statsRes, analyticsRes, googleStatusRes] = await Promise.all([
    getLoginLogs({ page: 1, limit: 25 }),
    getLoginLogStats(),
    getLoginAnalytics(14),
    getAuditGoogleIntegrationAction(),
  ]);

  return (
    <LoginLogsClient
      initialLogs={initialLogsRes?.data || []}
      initialPagination={initialLogsRes?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
      initialStats={statsRes?.data || { totalLogins: 0, successCount: 0, failedCount: 0, vpnCount: 0, uniqueUsersCount: 0, last24hCount: 0 }}
      initialAnalytics={analyticsRes?.data || { dailyTrend: [], deviceDist: [], topCities: [], topBrowsers: [], topOs: [], topFailedTargets: [] }}
      initialGoogleStatus={googleStatusRes?.data || null}
      currentUser={session.user}
      canDelete={canDeleteAudit}
    />
  );
}
