import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { db } from "@/lib/db";
import {
  taskSubmission,
  task,
  pptModule,
  attendanceSession,
} from "@/db/schema";
import { and, desc, eq, gte, isNull, lte, or } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = parseInt(session.user.id, 10);
    if (isNaN(userId)) {
      return NextResponse.json({ error: "Invalid user session" }, { status: 400 });
    }

    const now = new Date();
    const recentSince = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000); // 14 days

    const results = await Promise.allSettled([
      db.query.taskSubmission.findMany({
        where: and(
          eq(taskSubmission.memberId, userId),
          or(
            eq(taskSubmission.status, "APPROVED"),
            eq(taskSubmission.status, "REJECTED")
          )
        ),
        orderBy: [desc(taskSubmission.submittedAt)],
        limit: 8,
        with: {
          task: {
            columns: { id: true, title: true, rewardXp: true },
          },
        },
      }),
      db.query.task.findMany({
        where: and(
          or(isNull(task.publishedAt), lte(task.publishedAt, now)),
          or(
            and(gte(task.publishedAt, recentSince), lte(task.publishedAt, now)),
            and(isNull(task.publishedAt), gte(task.createdAt, recentSince))
          )
        ),
        orderBy: [desc(task.publishedAt), desc(task.createdAt)],
        limit: 6,
        columns: {
          id: true,
          title: true,
          category: true,
          rewardXp: true,
          deadline: true,
          publishedAt: true,
          createdAt: true,
        },
      }),
      db.query.pptModule.findMany({
        where: and(
          eq(pptModule.isPublished, true),
          or(isNull(pptModule.publishedAt), lte(pptModule.publishedAt, now)),
          or(
            and(gte(pptModule.publishedAt, recentSince), lte(pptModule.publishedAt, now)),
            and(isNull(pptModule.publishedAt), gte(pptModule.createdAt, recentSince))
          )
        ),
        orderBy: [desc(pptModule.publishedAt), desc(pptModule.createdAt)],
        limit: 5,
        columns: {
          id: true,
          slug: true,
          title: true,
          publishedAt: true,
          createdAt: true,
        },
      }),
      db.query.attendanceSession.findMany({
        where: eq(attendanceSession.isActive, true),
        orderBy: [desc(attendanceSession.date)],
        limit: 3,
        // Never select or return secret QR token column
        columns: {
          id: true,
          title: true,
          date: true,
          startTime: true,
          endTime: true,
          createdAt: true,
        },
      }),
    ]);

    const submissions = results[0].status === "fulfilled" ? results[0].value || [] : [];
    const recentTasks = results[1].status === "fulfilled" ? results[1].value || [] : [];
    const recentModules = results[2].status === "fulfilled" ? results[2].value || [] : [];
    const activeSessions = results[3].status === "fulfilled" ? results[3].value || [] : [];

    const notifications = [];

    for (const sub of submissions) {
      const isApproved = sub.status === "APPROVED";
      const xpEarned = sub.xpEarned ?? sub.task?.rewardXp ?? 0;
      notifications.push({
        id: `sub-${sub.id}-${sub.status}`,
        type: isApproved ? "TASK_APPROVED" : "TASK_REJECTED",
        title: isApproved ? "Tugas Disetujui!" : "Perlu Revisi Tugas",
        message: isApproved
          ? `"${sub.task?.title || "Quest"}" selesai${xpEarned > 0 ? ` (+${xpEarned} XP)` : ""}.`
          : `"${sub.task?.title || "Quest"}" memerlukan perbaikan${sub.feedback ? `: ${sub.feedback.slice(0, 80)}` : "."}`,
        href: `/member/tugas?taskId=${sub.taskId}`,
        createdAt: (sub.submittedAt || now).toISOString(),
      });
    }

    for (const s of activeSessions) {
      const endMs = s.endTime ? new Date(s.endTime).getTime() : null;
      if (endMs && endMs < now.getTime()) continue;
      notifications.push({
        id: `att-${s.id}`,
        type: "ATTENDANCE_OPEN",
        title: "Sesi Presensi Dibuka",
        message: `Segera lakukan presensi untuk "${s.title}".`,
        href: "/member/absensi",
        createdAt: (s.startTime || s.date || s.createdAt || now).toISOString(),
      });
    }

    for (const tk of recentTasks) {
      const ts = tk.publishedAt || tk.createdAt || now;
      notifications.push({
        id: `task-${tk.id}`,
        type: "NEW_TASK",
        title: tk.category === "MAIN" ? "Main Quest Baru Dirilis" : "Side Quest Baru Dirilis",
        message: `"${tk.title}"${tk.rewardXp ? ` • +${tk.rewardXp} XP` : ""}`,
        href: `/member/tugas?taskId=${tk.id}`,
        createdAt: new Date(ts).toISOString(),
      });
    }

    for (const mod of recentModules) {
      const ts = mod.publishedAt || mod.createdAt || now;
      notifications.push({
        id: `ppt-${mod.id}`,
        type: "NEW_MATERIAL",
        title: "Materi Baru Tersedia",
        message: `Modul "${mod.title}" sudah dapat dipelajari.`,
        href: `/member/materi/${mod.slug || mod.id}`,
        createdAt: new Date(ts).toISOString(),
      });
    }

    notifications.sort((a, b) => {
      // Keep active attendance pinned near top if recent
      if (a.type === "ATTENDANCE_OPEN" && b.type !== "ATTENDANCE_OPEN") return -1;
      if (b.type === "ATTENDANCE_OPEN" && a.type !== "ATTENDANCE_OPEN") return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return NextResponse.json({
      notifications: notifications.slice(0, 20),
    });
  } catch (error) {
    console.error("[notifications API] Error:", error);
    return NextResponse.json(
      { error: "Gagal memuat notifikasi" },
      { status: 500 }
    );
  }
}
