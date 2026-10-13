import { NextResponse } from "next/server";
import { generateMonthlyLoginAuditReport } from "@/lib/googleLoginAudit";

export const dynamic = "force-dynamic";

/**
 * Automated Monthly Login Audit Report Generator
 * Can be triggered on the 1st of each month via Vercel Cron, Crontab, or external scheduler
 */
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const authHeader = req.headers.get("authorization");
    const secretKey = searchParams.get("key");

    const expectedSecret = process.env.CRON_SECRET || process.env.NEXTAUTH_SECRET;

    // Optional secret verification
    if (expectedSecret && secretKey !== expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
      // In development or if no secret header sent, verify or check admin key
      if (process.env.NODE_ENV === "production" && !authHeader?.includes(expectedSecret)) {
        return NextResponse.json({ error: "Unauthorized cron trigger" }, { status: 401 });
      }
    }

    // Optional query overrides (?month=9&year=2026)
    const queryMonth = searchParams.get("month") ? parseInt(searchParams.get("month"), 10) : undefined;
    const queryYear = searchParams.get("year") ? parseInt(searchParams.get("year"), 10) : undefined;

    const result = await generateMonthlyLoginAuditReport({
      targetMonth: queryMonth,
      targetYear: queryYear,
      triggeredBy: "Automated Monthly Cron",
    });

    return NextResponse.json({
      success: true,
      message: `Laporan audit login bulanan untuk ${result.period} berhasil dibuat dan diarsipkan di Google Drive`,
      data: result,
    });
  } catch (error) {
    console.error("[CronMonthlyAudit] Error executing cron:", error);
    return NextResponse.json({
      success: false,
      error: error.message || "Failed to generate monthly audit report",
    }, { status: 500 });
  }
}
