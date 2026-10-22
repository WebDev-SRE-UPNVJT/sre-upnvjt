"use server";

import { db } from "@/lib/db";
import {
  ttsSubmission,
  ttsCrossword,
  taskSubmission,
  task,
  user,
  mentorGroup,
  mentorGroupMember,
} from "@/db/schema";
import { desc, asc, eq, and, or, inArray } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";
import { revalidatePath } from "next/cache";

/**
 * Helper to determine Mentor Scope
 */
async function getMentorScope(userId, roleName) {
  const isSuperAdmin = roleName === "SUPER_ADMIN";
  const isMentor = (roleName || "").toUpperCase().includes("MENTOR");

  if (isSuperAdmin) {
    return { isRestrictedMentor: false, myGroupIds: [], allowedMemberUserIds: [] };
  }

  if (isMentor) {
    const myGroups = await db.query.mentorGroup.findMany({
      where: or(
        eq(mentorGroup.mentorId, userId),
        eq(mentorGroup.coMentorId, userId)
      ),
      with: {
        members: {
          with: {
            user: {
              with: {
                role: { columns: { name: true } },
              },
            },
          },
        },
      },
    });

    const myGroupIds = myGroups.map((g) => g.id);
    const allowedMemberUserIds = new Set();
    myGroups.forEach((g) => {
      (g.members || []).forEach((m) => {
        allowedMemberUserIds.add(m.userId);
      });
    });

    return {
      isRestrictedMentor: true,
      myGroups,
      myGroupIds,
      allowedMemberUserIds: Array.from(allowedMemberUserIds),
    };
  }

  return { isRestrictedMentor: false, myGroupIds: [], allowedMemberUserIds: [] };
}

/**
 * Fetch all TTS Log Data with Group Mentoring breakdown
 */
export async function getTTSLogsData(filters = {}) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return { success: false, error: "Harap login terlebih dahulu" };
    }

    const currentUserId = parseInt(session.user.id);
    const roleName = session.user.roleName || "";
    const isSuperAdmin = roleName === "SUPER_ADMIN";

    const canAccess =
      hasAccess(session.user, "tts_logs", "read") ||
      hasAccess(session.user, "tts", "read") ||
      roleName.toUpperCase().includes("MENTOR") ||
      isSuperAdmin;

    if (!canAccess) {
      return { success: false, error: "Anda tidak memiliki hak akses melihat Log TTS." };
    }

    // 1. Mentor Scope
    const mentorScope = await getMentorScope(currentUserId, roleName);

    // 2. Fetch all mentor groups with mentors and members
    const allMentorGroups = await db.query.mentorGroup.findMany({
      orderBy: [asc(mentorGroup.name)],
      with: {
        mentor: { columns: { id: true, name: true, email: true } },
        coMentor: { columns: { id: true, name: true, email: true } },
        members: {
          with: {
            user: {
              columns: { id: true, name: true, npm: true, email: true, profilePictureUrl: true },
              with: {
                department: { columns: { name: true, code: true } },
                division: { columns: { name: true } },
                role: { columns: { name: true } },
              },
            },
          },
        },
      },
    });

    // Build user -> mentorGroup mapping
    const userToGroupMap = new Map();
    allMentorGroups.forEach((group) => {
      (group.members || []).forEach((m) => {
        userToGroupMap.set(m.userId, {
          groupId: group.id,
          groupName: group.name,
          groupCode: group.code,
          mentorId: group.mentor?.id,
          mentorName: group.mentor?.name || "-",
          coMentorId: group.coMentor?.id,
          coMentorName: group.coMentor?.name || null,
        });
      });
    });

    // 3. Fetch all TTS Crosswords for dropdown filter
    const allCrosswords = await db.query.ttsCrossword.findMany({
      orderBy: [desc(ttsCrossword.createdAt)],
      columns: {
        id: true,
        title: true,
        slug: true,
        rewardXp: true,
        maxRetryAttempts: true,
        wrongAnswerBehavior: true,
      },
    });

    // 4. Fetch TTS submissions from ttsSubmission table
    const ttsSubmissions = await db.query.ttsSubmission.findMany({
      orderBy: [desc(ttsSubmission.submittedAt)],
      with: {
        crossword: true,
        member: {
          columns: { id: true, name: true, npm: true, email: true, profilePictureUrl: true },
          with: {
            department: { columns: { name: true, code: true } },
            division: { columns: { name: true } },
            role: { columns: { name: true } },
          },
        },
        task: {
          columns: { id: true, title: true, category: true, rewardXp: true },
        },
      },
    });

    // 5. Check taskSubmissions for any legacy TTS tasks not yet in ttsSubmission
    const existingTaskSubIds = new Set(ttsSubmissions.map((s) => s.taskSubmissionId).filter(Boolean));
    const legacyTaskSubs = await db.query.taskSubmission.findMany({
      where: and(
        eq(taskSubmission.status, "APPROVED")
      ),
      orderBy: [desc(taskSubmission.submittedAt)],
      with: {
        task: {
          with: {
            ttsCrossword: true,
          },
        },
        member: {
          columns: { id: true, name: true, npm: true, email: true, profilePictureUrl: true },
          with: {
            department: { columns: { name: true, code: true } },
            division: { columns: { name: true } },
            role: { columns: { name: true } },
          },
        },
      },
    });

    const synthesizedLegacy = [];
    legacyTaskSubs.forEach((ts) => {
      if (
        ts.task?.ttsCrossword &&
        !existingTaskSubIds.has(ts.id) &&
        Array.isArray(ts.answers) &&
        ts.answers.length > 0
      ) {
        synthesizedLegacy.push({
          id: `task_${ts.id}`,
          crosswordId: ts.task.ttsCrossword.id,
          memberId: ts.memberId,
          taskId: ts.taskId,
          taskSubmissionId: ts.id,
          score: ts.score || 0,
          correctCount: ts.correctCount || 0,
          wrongCount: ts.wrongCount || 0,
          mistakeAttempts: ts.wrongCount || 0,
          totalQuestions: ts.totalQuestions || (Array.isArray(ts.answers) ? ts.answers.length : 0),
          xpEarned: ts.xpEarned || 0,
          timeTakenSeconds: ts.timeTakenSeconds || 0,
          answers: ts.answers || [],
          status: "COMPLETED",
          submittedAt: ts.submittedAt,
          crossword: ts.task.ttsCrossword,
          member: ts.member,
          task: {
            id: ts.task.id,
            title: ts.task.title,
            category: ts.task.category,
            rewardXp: ts.task.rewardXp,
          },
        });
      }
    });

    // Merge and format all submissions
    const rawAllSubmissions = [...ttsSubmissions, ...synthesizedLegacy];

    // Filter by mentor scope if user is restricted mentor
    const scopedSubmissions = mentorScope.isRestrictedMentor
      ? rawAllSubmissions.filter((sub) => mentorScope.allowedMemberUserIds.includes(sub.memberId))
      : rawAllSubmissions;

    // Attach Mentoring Group Info to each submission
    const formattedSubmissions = scopedSubmissions.map((sub) => {
      const groupInfo = userToGroupMap.get(sub.memberId) || null;
      return {
        ...sub,
        mentorGroup: groupInfo,
      };
    });

    // 6. Build Mentoring Group Aggregates
    const relevantGroups = mentorScope.isRestrictedMentor
      ? allMentorGroups.filter((g) => mentorScope.myGroupIds.includes(g.id))
      : allMentorGroups;

    const groupStats = relevantGroups.map((group) => {
      const groupMemberIds = (group.members || []).map((m) => m.userId);
      const groupSubs = formattedSubmissions.filter((s) => groupMemberIds.includes(s.memberId));

      const submittedMemberIds = new Set(groupSubs.map((s) => s.memberId));
      const totalScoreSum = groupSubs.reduce((acc, s) => acc + (s.score || 0), 0);
      const averageScore = groupSubs.length > 0 ? Math.round(totalScoreSum / groupSubs.length) : 0;
      const totalMistakes = groupSubs.reduce((acc, s) => acc + (s.mistakeAttempts || s.wrongCount || 0), 0);

      return {
        groupId: group.id,
        groupName: group.name,
        groupCode: group.code,
        mentor: group.mentor,
        coMentor: group.coMentor,
        totalMembers: group.members.length,
        submittedCount: submittedMemberIds.size,
        totalSubmissions: groupSubs.length,
        averageScore,
        totalMistakes,
        submissions: groupSubs,
        members: (group.members || []).map((m) => m.user).filter(Boolean),
      };
    });

    // 7. Overall Summary Metrics
    const totalSubmissionsCount = formattedSubmissions.length;
    const avgScoreAll =
      totalSubmissionsCount > 0
        ? Math.round(formattedSubmissions.reduce((acc, s) => acc + (s.score || 0), 0) / totalSubmissionsCount)
        : 0;
    const totalMistakesAll = formattedSubmissions.reduce(
      (acc, s) => acc + (s.mistakeAttempts || s.wrongCount || 0),
      0
    );
    const perfectScoresCount = formattedSubmissions.filter((s) => s.score === 100).length;

    return {
      success: true,
      data: {
        submissions: formattedSubmissions,
        groupStats,
        mentorGroups: relevantGroups.map((g) => ({
          id: g.id,
          name: g.name,
          code: g.code,
          mentorName: g.mentor?.name || "-",
          coMentorName: g.coMentor?.name || null,
        })),
        crosswords: allCrosswords,
        metrics: {
          totalSubmissions: totalSubmissionsCount,
          averageScore: avgScoreAll,
          totalMistakes: totalMistakesAll,
          perfectScoresCount,
        },
        isRestrictedMentor: mentorScope.isRestrictedMentor,
        currentRole: roleName,
      },
    };
  } catch (error) {
    console.error("Error getTTSLogsData:", error);
    return { success: false, error: error.message };
  }
}

/**
 * Delete a TTS Submission (Admins only)
 */
export async function deleteTTSSubmission(submissionId) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return { success: false, error: "Harap login terlebih dahulu" };
    }

    const canDelete =
      hasAccess(session.user, "tts_logs", "delete") ||
      hasAccess(session.user, "tts", "delete") ||
      session.user.roleName === "SUPER_ADMIN";

    if (!canDelete) {
      return { success: false, error: "Anda tidak memiliki wewenang untuk menghapus rekaman Log TTS." };
    }

    const numId = parseInt(submissionId);
    if (!isNaN(numId)) {
      await db.delete(ttsSubmission).where(eq(ttsSubmission.id, numId));
    }

    revalidatePath("/tts-logs");
    return { success: true, message: "Rekaman Log TTS berhasil dihapus." };
  } catch (error) {
    console.error("Error deleteTTSSubmission:", error);
    return { success: false, error: error.message };
  }
}
