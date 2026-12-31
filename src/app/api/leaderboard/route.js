import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { user, memberProfile, division, xpTransaction, role, department } from "@/db/schema";
import { eq, desc, asc, gte, sql, and, or } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getAugmentedLeaderboard } from "@/lib/dummyLeaderboard";

/**
 * GET /api/leaderboard?period=all|month|week
 */
export async function GET(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") ?? "all";

    let ranked = [];

    if (period === "all") {
      // All-time leaderboard from memberProfile (Khusus role MEMBER & Exclude Departemen SYS)
      const data = await db
        .select({
          id:                user.id,
          name:              user.name,
          npm:               user.npm,
          profilePictureUrl: user.profilePictureUrl,
          xp:                memberProfile.xp,
          level:             memberProfile.level,
          divisionName:      division.name,
          roleName:          role.name,
        })
        .from(memberProfile)
        .innerJoin(user, eq(user.id, memberProfile.userId))
        .leftJoin(role, eq(role.id, user.roleId))
        .leftJoin(department, eq(department.id, user.departmentId))
        .leftJoin(division, eq(division.id, user.divisionId))
        .where(
          and(
            or(
              sql`LOWER(${role.name}) = 'member'`,
              sql`LOWER(${role.name}) LIKE '%member%'`,
              sql`${role.name} IS NULL`
            ),
            sql`COALESCE(LOWER(${department.code}), '') NOT IN ('sys', 'system')`,
            sql`COALESCE(LOWER(${department.name}), '') NOT LIKE '%sys%'`,
            sql`COALESCE(LOWER(${division.name}), '') NOT LIKE '%sys%'`
          )
        )
        .orderBy(desc(memberProfile.xp), asc(user.id), asc(user.name));

      ranked = data;

    } else {
      // Period-based query from xpTransaction
      const now = new Date();
      let startDate;

      if (period === "month") {
        // Awal bulan ini (00:00:00)
        startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      } else {
        // Awal minggu ini (Senin 00:00:00)
        const dayOfWeek = now.getDay();
        const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        startDate = new Date(now);
        startDate.setDate(now.getDate() + diffToMonday);
        startDate.setHours(0, 0, 0, 0);
      }

      // SUM XP per user dari xpTransaction dalam rentang waktu
      const sumExpr = sql`COALESCE(SUM(${xpTransaction.amount}), 0)`;
      const xpByUser = await db
        .select({
          userId:  xpTransaction.userId,
          totalXp: sumExpr,
        })
        .from(xpTransaction)
        .where(
          and(
            gte(xpTransaction.createdAt, startDate),
            sql`${xpTransaction.amount} > 0`
          )
        )
        .groupBy(xpTransaction.userId)
        .orderBy(desc(sumExpr), asc(xpTransaction.userId));

      if (xpByUser.length === 0) {
        return NextResponse.json(getAugmentedLeaderboard([]));
      }

      // Join dengan data user (Khusus role MEMBER & Exclude Departemen SYS)
      const users = await db
        .select({
          id:                user.id,
          name:              user.name,
          npm:               user.npm,
          profilePictureUrl: user.profilePictureUrl,
          totalXp:           memberProfile.xp,
          level:             memberProfile.level,
          divisionName:      division.name,
          roleName:          role.name,
        })
        .from(user)
        .leftJoin(role, eq(role.id, user.roleId))
        .leftJoin(memberProfile, eq(memberProfile.userId, user.id))
        .leftJoin(department, eq(department.id, user.departmentId))
        .leftJoin(division, eq(division.id, user.divisionId))
        .where(
          and(
            or(
              sql`LOWER(${role.name}) = 'member'`,
              sql`LOWER(${role.name}) LIKE '%member%'`,
              sql`${role.name} IS NULL`
            ),
            sql`COALESCE(LOWER(${department.code}), '') NOT IN ('sys', 'system')`,
            sql`COALESCE(LOWER(${department.name}), '') NOT LIKE '%sys%'`,
            sql`COALESCE(LOWER(${division.name}), '') NOT LIKE '%sys%'`
          )
        );

      const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

      ranked = xpByUser
        .filter((row) => Boolean(userMap[row.userId]))
        .map((row) => ({
          ...userMap[row.userId],
          xp: Number(row.totalXp),
        }));
    }

    const result = getAugmentedLeaderboard(ranked);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[leaderboard] error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
