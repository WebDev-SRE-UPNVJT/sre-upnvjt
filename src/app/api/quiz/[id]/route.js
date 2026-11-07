import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { quiz, quizQuestion, quizSubmission } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";

export async function GET(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id);

    const result = await db.query.quiz.findFirst({
      where: (t, { eq }) => eq(t.id, id),
      with: {
        questions: { orderBy: [asc(quizQuestion.order)] },
      },
    });

    if (!result) return NextResponse.json({ error: "Quiz not found" }, { status: 404 });

    // Determine if requester is an admin/author with quiz management permissions
    const isAdmin = Boolean(
      session?.user && (
        hasAccess(session.user, "quiz", "update") ||
        hasAccess(session.user, "quiz", "read") ||
        session.user.roleName === "SUPER_ADMIN" ||
        session.user.roleName === "ADMIN"
      )
    );

    // Redact answer keys (correctOptionId) for students / unauthorized callers
    if (!isAdmin && result.questions) {
      result.questions = result.questions.map(({ correctOptionId, ...safeQ }) => safeQ);
    }

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized: Silakan login terlebih dahulu." }, { status: 401 });
    }

    const canUpdate =
      hasAccess(session.user, "quiz", "update") ||
      session.user.roleName === "SUPER_ADMIN" ||
      session.user.roleName === "ADMIN";

    if (!canUpdate) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki izin untuk mengubah kuis." },
        { status: 403 }
      );
    }

    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id);
    const body = await req.json();
    const { title, description, timeLimitMinutes, passingScore, rewardXp, isPublished } = body;

    if (!title) {
      return NextResponse.json({ error: "Judul kuis wajib diisi" }, { status: 400 });
    }

    const [updated] = await db.update(quiz)
      .set({
        title,
        description: description || null,
        timeLimitMinutes: timeLimitMinutes ? parseInt(timeLimitMinutes) : null,
        passingScore: passingScore ? parseInt(passingScore) : 70,
        rewardXp: rewardXp ? parseInt(rewardXp) : 0,
        isPublished: Boolean(isPublished),
      })
      .where(eq(quiz.id, id))
      .returning();

    return NextResponse.json({ success: true, quiz: updated });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized: Silakan login terlebih dahulu." }, { status: 401 });
    }

    const canDelete =
      hasAccess(session.user, "quiz", "delete") ||
      session.user.roleName === "SUPER_ADMIN" ||
      session.user.roleName === "ADMIN";

    if (!canDelete) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki izin untuk menghapus kuis." },
        { status: 403 }
      );
    }

    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id);

    // Delete dependent submissions, then questions, then the quiz
    await db.delete(quizSubmission).where(eq(quizSubmission.quizId, id));
    await db.delete(quizQuestion).where(eq(quizQuestion.quizId, id));
    await db.delete(quiz).where(eq(quiz.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
