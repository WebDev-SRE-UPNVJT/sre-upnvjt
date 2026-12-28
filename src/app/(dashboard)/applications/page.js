import React from "react";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { hasAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { memberApplication, recruitmentPeriod } from "@/db/schema";
import { desc, sql } from "drizzle-orm";
import { getFormAvailability } from "@/lib/publishUtils";
import ApplicationsClient from "./ApplicationsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Recruitment & Applications | SRE Portal",
  description: "Kelola periode Open Recruitment, pertanyaan dinamis, dan seleksi pendaftar SRE UPNVJT.",
};

export default async function ApplicationsAdminPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) redirect("/login");
  if (!hasAccess(session.user, "applications", "read") && !hasAccess(session.user, "users", "read")) {
    redirect("/dashboard?error=unauthorized");
  }

  const [applicationsData, periodsData, counts] = await Promise.all([
    db.query.memberApplication.findMany({
      orderBy: [desc(memberApplication.appliedAt)],
      with: {
        period: {
          columns: { id: true, title: true, slug: true, targetLabel: true },
        },
        reviewedBy: {
          columns: { id: true, name: true },
        },
      },
    }),
    db.query.recruitmentPeriod.findMany({
      orderBy: [desc(recruitmentPeriod.isDefault), desc(recruitmentPeriod.createdAt)],
    }),
    db
      .select({
        periodId: memberApplication.periodId,
        total: sql`count(*)::int`,
      })
      .from(memberApplication)
      .groupBy(memberApplication.periodId),
  ]);

  const countMap = new Map(counts.map((c) => [c.periodId, Number(c.total || 0)]));
  const periods = periodsData.map((p) => {
    const applicantCount = countMap.get(p.id) || 0;
    const availability = getFormAvailability(
      { ...p, maxResponses: p.maxApplicants },
      applicantCount
    );
    return {
      ...p,
      applicantCount,
      availability,
    };
  });

  return (
    <ApplicationsClient
      initialApplications={applicationsData}
      initialPeriods={periods}
      currentUser={session.user}
    />
  );
}
