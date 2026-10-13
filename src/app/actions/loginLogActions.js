"use server";

import { db } from "@/lib/db";
import { loginLog } from "@/db/schema";
import { eq, desc, and, or, ilike, sql, gte, lt } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";

function checkAuditAccess(session, action = "read") {
  if (!session?.user) return false;
  if (session.user.roleName === "SUPER_ADMIN" || session.user.roleName === "ADMIN") return true;
  return hasAccess(session.user, "audit_logs", action) || hasAccess(session.user, "users", action);
}

function checkAuditDeleteAccess(session) {
  if (!session?.user) return false;
  if (session.user.roleName === "SUPER_ADMIN") return true;
  return hasAccess(session.user, "audit_logs", "delete");
}

/**
 * Fetch paginated login activity logs with optional filtering
 */
export async function getLoginLogs({
  page = 1,
  limit = 20,
  status = "",
  search = "",
  userId = null,
  isVpn = null,
} = {}) {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditAccess(session, "read")) {
      return { success: false, error: "Unauthorized" };
    }

    const offset = (Math.max(1, page) - 1) * limit;
    const conditions = [];

    // Filter by user ID if requested
    if (userId) {
      conditions.push(eq(loginLog.userId, parseInt(userId, 10)));
    }

    // Filter by status (SUCCESS / FAILED)
    if (status && status !== "ALL") {
      conditions.push(eq(loginLog.status, status));
    }

    // Filter by VPN / Proxy detection
    if (isVpn !== null && isVpn !== undefined && isVpn !== "") {
      conditions.push(eq(loginLog.isVpn, isVpn === true || isVpn === "true"));
    }

    // Search keyword across email, name, IP, city, browser, ISP
    if (search && search.trim() !== "") {
      const q = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(loginLog.email, q),
          ilike(loginLog.name, q),
          ilike(loginLog.ipAddress, q),
          ilike(loginLog.city, q),
          ilike(loginLog.country, q),
          ilike(loginLog.isp, q),
          ilike(loginLog.browser, q),
          ilike(loginLog.os, q)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Fetch logs
    const logs = await db
      .select()
      .from(loginLog)
      .where(whereClause)
      .orderBy(desc(loginLog.createdAt))
      .limit(limit)
      .offset(offset);

    // Count total rows
    const countResult = await db
      .select({ count: sql`count(*)::int` })
      .from(loginLog)
      .where(whereClause);

    const total = countResult[0]?.count || 0;

    return {
      success: true,
      data: logs,
      pagination: {
        page: Math.max(1, page),
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  } catch (error) {
    console.error("Failed to fetch login logs:", error);
    return { success: false, error: "Gagal memuat data log login." };
  }
}

/**
 * Fetch high-level statistics for login monitoring
 */
export async function getLoginLogStats() {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditAccess(session, "read")) {
      return { success: false, error: "Unauthorized" };
    }

    const [stats] = await db
      .select({
        totalLogins: sql`count(*)::int`,
        successCount: sql`count(case when ${loginLog.status} = 'SUCCESS' then 1 end)::int`,
        failedCount: sql`count(case when ${loginLog.status} = 'FAILED' then 1 end)::int`,
        vpnCount: sql`count(case when ${loginLog.isVpn} = true then 1 end)::int`,
        uniqueUsersCount: sql`count(distinct ${loginLog.userId})::int`,
        last24hCount: sql`count(case when ${loginLog.createdAt} >= (NOW() - INTERVAL '24 hours') then 1 end)::int`,
      })
      .from(loginLog);

    return {
      success: true,
      data: {
        totalLogins: Number(stats?.totalLogins || 0),
        successCount: Number(stats?.successCount || 0),
        failedCount: Number(stats?.failedCount || 0),
        vpnCount: Number(stats?.vpnCount || 0),
        uniqueUsersCount: Number(stats?.uniqueUsersCount || 0),
        last24hCount: Number(stats?.last24hCount || 0),
      },
    };
  } catch (error) {
    console.error("Failed to fetch login log stats:", error.message || error);
    return { 
      success: true, 
      data: { totalLogins: 0, successCount: 0, failedCount: 0, vpnCount: 0, uniqueUsersCount: 0, last24hCount: 0 } 
    };
  }
}

/**
 * Fetch analytics summary (daily trends, device breakdown, top locations, security threats)
 */
export async function getLoginAnalytics(days = 14) {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditAccess(session, "read")) {
      return { success: false, error: "Unauthorized" };
    }

    const intervalDays = Math.max(1, Number(days) || 14);

    // 1. Daily trend (SUCCESS vs FAILED)
    const dailyTrend = await db
      .select({
        date: sql`to_char((${loginLog.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD')`,
        total: sql`count(*)::int`,
        success: sql`count(case when ${loginLog.status} = 'SUCCESS' then 1 end)::int`,
        failed: sql`count(case when ${loginLog.status} = 'FAILED' then 1 end)::int`,
      })
      .from(loginLog)
      .where(sql`${loginLog.createdAt} >= (NOW() - INTERVAL '${sql.raw(intervalDays.toString())} days')`)
      .groupBy(sql`to_char((${loginLog.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD')`)
      .orderBy(sql`to_char((${loginLog.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD')`);

    // 2. Device distribution
    const deviceDist = await db
      .select({
        device: sql`COALESCE(${loginLog.deviceType}, 'desktop')`,
        count: sql`count(*)::int`,
      })
      .from(loginLog)
      .groupBy(sql`COALESCE(${loginLog.deviceType}, 'desktop')`);

    // 3. Top Cities
    const topCities = await db
      .select({
        city: sql`COALESCE(${loginLog.city}, 'Unknown')`,
        count: sql`count(*)::int`,
      })
      .from(loginLog)
      .where(sql`${loginLog.city} IS NOT NULL AND ${loginLog.city} != ''`)
      .groupBy(sql`COALESCE(${loginLog.city}, 'Unknown')`)
      .orderBy(desc(sql`count(*)`))
      .limit(5);

    // 4. Top Browsers & OS
    const topBrowsers = await db
      .select({
        browser: sql`COALESCE(${loginLog.browser}, 'Unknown')`,
        count: sql`count(*)::int`,
      })
      .from(loginLog)
      .groupBy(sql`COALESCE(${loginLog.browser}, 'Unknown')`)
      .orderBy(desc(sql`count(*)`))
      .limit(5);

    const topOs = await db
      .select({
        os: sql`COALESCE(${loginLog.os}, 'Unknown')`,
        count: sql`count(*)::int`,
      })
      .from(loginLog)
      .groupBy(sql`COALESCE(${loginLog.os}, 'Unknown')`)
      .orderBy(desc(sql`count(*)`))
      .limit(5);

    // 5. Security threat: Top failed login targets
    const topFailedTargets = await db
      .select({
        email: loginLog.email,
        failCount: sql`count(*)::int`,
        lastAttempt: sql`max(${loginLog.createdAt})`,
      })
      .from(loginLog)
      .where(eq(loginLog.status, "FAILED"))
      .groupBy(loginLog.email)
      .orderBy(desc(sql`count(*)`))
      .limit(5);

    return {
      success: true,
      data: {
        dailyTrend,
        deviceDist,
        topCities,
        topBrowsers,
        topOs,
        topFailedTargets,
      },
    };
  } catch (error) {
    console.error("Failed to fetch login analytics:", error.message || error);
    return { 
      success: true, 
      data: { dailyTrend: [], deviceDist: [], topCities: [], topBrowsers: [], topOs: [], topFailedTargets: [] } 
    };
  }
}

/**
 * Delete a specific login log entry (requires delete permission)
 */
export async function deleteLoginLog(id) {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditDeleteAccess(session)) {
      return { success: false, error: "Anda tidak memiliki hak akses untuk menghapus log audit." };
    }

    await db.delete(loginLog).where(eq(loginLog.id, parseInt(id, 10)));
    return { success: true };
  } catch (error) {
    console.error("Failed to delete login log:", error);
    return { success: false, error: "Gagal menghapus log." };
  }
}

/**
 * Purge logs older than X days (requires delete permission)
 */
export async function purgeOldLoginLogs(days = 30) {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditDeleteAccess(session)) {
      return { success: false, error: "Anda tidak memiliki hak akses untuk membersihkan log audit." };
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - parseInt(days, 10));

    await db.delete(loginLog).where(lt(loginLog.createdAt, cutoff));
    return { success: true };
  } catch (error) {
    console.error("Failed to purge login logs:", error);
    return { success: false, error: "Gagal membersihkan log lama." };
  }
}

/**
 * Fetch personal login history for the currently authenticated member
 */
export async function getMyLoginLogs(limit = 10) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized" };
    }

    const userId = parseInt(session.user.id, 10);
    const logs = await db
      .select()
      .from(loginLog)
      .where(eq(loginLog.userId, userId))
      .orderBy(desc(loginLog.createdAt))
      .limit(limit);

    return { success: true, data: logs };
  } catch (error) {
    console.error("Failed to fetch personal login logs:", error);
    return { success: false, error: "Gagal memuat riwayat login pribadi." };
  }
}

/**
 * Get Google Drive & Realtime Spreadsheet integration status
 */
export async function getAuditGoogleIntegrationAction() {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditAccess(session, "read")) {
      return { success: false, error: "Unauthorized" };
    }

    const { getLoginAuditIntegrationStatus } = await import("@/lib/googleLoginAudit");
    const status = await getLoginAuditIntegrationStatus();
    return { success: true, data: status };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Trigger immediate setup / verification of Master Realtime Spreadsheet
 */
export async function syncMasterSheetNowAction() {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditAccess(session, "read")) {
      return { success: false, error: "Unauthorized" };
    }

    const { getOrCreateLoginAuditSpreadsheet } = await import("@/lib/googleLoginAudit");
    const res = await getOrCreateLoginAuditSpreadsheet();
    return { success: true, data: res };
  } catch (err) {
    console.error("Failed to sync master sheet:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Generate monthly login audit report in designated Google Drive folder
 */
export async function generateMonthlyAuditReportAction(targetMonth, targetYear) {
  try {
    const session = await getServerSession(authOptions);
    if (!checkAuditAccess(session, "read")) {
      return { success: false, error: "Unauthorized" };
    }

    const { generateMonthlyLoginAuditReport } = await import("@/lib/googleLoginAudit");
    const res = await generateMonthlyLoginAuditReport({
      targetMonth: targetMonth ? parseInt(targetMonth, 10) : undefined,
      targetYear: targetYear ? parseInt(targetYear, 10) : undefined,
      triggeredBy: session.user.name || "Admin SRE",
    });

    return { success: true, data: res };
  } catch (err) {
    console.error("Failed to generate monthly audit report:", err);
    return { success: false, error: err.message };
  }
}

