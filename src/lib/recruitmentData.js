import { db } from "@/lib/db";
import { recruitmentPeriod, memberApplication, department } from "@/db/schema";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getFormAvailability } from "@/lib/publishUtils";

export async function getPublicRecruitmentData() {
  const [periodsData, counts, departments] = await Promise.all([
    db.query.recruitmentPeriod.findMany({
      where: eq(recruitmentPeriod.isPublished, true),
      orderBy: [desc(recruitmentPeriod.isDefault), desc(recruitmentPeriod.createdAt)],
    }),
    db
      .select({
        periodId: memberApplication.periodId,
        total: sql`count(*)::int`,
      })
      .from(memberApplication)
      .groupBy(memberApplication.periodId),
    db.query.department.findMany({
      orderBy: [asc(department.name)],
      with: {
        divisions: {
          orderBy: (div, { asc }) => [asc(div.name)],
        },
      },
    }),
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

  const departmentOptions = departments.flatMap((dept) => {
    if (Array.isArray(dept.divisions) && dept.divisions.length > 0) {
      return dept.divisions.map((div) => `${dept.name} - ${div.name}`);
    }
    return [dept.name];
  });

  return { periods, departmentOptions };
}
