import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { recruitmentPeriod, memberApplication } from "@/db/schema";
import { eq, sql, and, ne } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { hasAccess } from "@/lib/permissions";
import { parseJakartaDate } from "@/lib/dateUtils";
import { getFormAvailability } from "@/lib/publishUtils";
import { clampMaxUploadMb } from "@/lib/fileValidation";

export const dynamic = "force-dynamic";

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function sanitizeQuestions(rawQuestions) {
  if (!Array.isArray(rawQuestions)) return [];
  return rawQuestions
    .map((q, idx) => ({
      id: String(q?.id || `q-${Date.now()}-${idx}`),
      type: ["text", "textarea", "radio", "checkbox", "select", "file"].includes(q?.type)
        ? q.type
        : "text",
      question: String(q?.question || "").trim(),
      options: Array.isArray(q?.options)
        ? q.options.map((opt) => String(opt || "").trim()).filter(Boolean)
        : [],
      required: Boolean(q?.required),
      allowedTypes: Array.isArray(q?.allowedTypes) && q.allowedTypes.length > 0 ? q.allowedTypes : ["all"],
      maxSizeMb: clampMaxUploadMb(q?.maxSizeMb),
    }))
    .filter((q) => q.question.length > 0);
}

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasAccess(session.user, "applications", "update")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: "ID periode tidak valid" }, { status: 400 });
    }

    const existing = await db.query.recruitmentPeriod.findFirst({
      where: eq(recruitmentPeriod.id, periodId),
    });
    if (!existing) {
      return NextResponse.json({ error: "Periode tidak ditemukan" }, { status: 404 });
    }

    const body = await req.json();
    const title = body.title !== undefined ? String(body.title).trim() : existing.title;
    if (!title) {
      return NextResponse.json({ error: "Judul periode wajib diisi." }, { status: 400 });
    }

    let slug = body.slug !== undefined ? slugify(body.slug) : existing.slug;
    if (!slug) slug = existing.slug;

    if (slug !== existing.slug) {
      const clash = await db.query.recruitmentPeriod.findFirst({
        where: and(eq(recruitmentPeriod.slug, slug), ne(recruitmentPeriod.id, periodId)),
        columns: { id: true },
      });
      if (clash) {
        return NextResponse.json(
          { error: `Slug "${slug}" sudah dipakai periode lain.` },
          { status: 400 }
        );
      }
    }

    const parsedOpenAt = body.openAt !== undefined ? (body.openAt ? parseJakartaDate(body.openAt) : null) : existing.openAt;
    const parsedCloseAt = body.closeAt !== undefined ? (body.closeAt ? parseJakartaDate(body.closeAt) : null) : existing.closeAt;

    if (parsedOpenAt && parsedCloseAt && parsedOpenAt >= parsedCloseAt) {
      return NextResponse.json(
        { error: "Jadwal tutup harus lebih lambat dari jadwal buka." },
        { status: 400 }
      );
    }

    let parsedMaxApplicants = existing.maxApplicants;
    if (body.maxApplicants !== undefined) {
      if (body.maxApplicants === null || String(body.maxApplicants).trim() === "") {
        parsedMaxApplicants = null;
      } else {
        const n = parseInt(body.maxApplicants, 10);
        if (isNaN(n) || n <= 0) {
          return NextResponse.json({ error: "Kuota pendaftar harus lebih dari 0." }, { status: 400 });
        }
        parsedMaxApplicants = n;
      }
    }

    const isDefault = body.isDefault !== undefined ? Boolean(body.isDefault) : existing.isDefault;
    if (isDefault) {
      await db.update(recruitmentPeriod).set({ isDefault: false }).where(ne(recruitmentPeriod.id, periodId));
    }

    const [updated] = await db
      .update(recruitmentPeriod)
      .set({
        slug,
        title,
        targetLabel: body.targetLabel !== undefined ? (String(body.targetLabel).trim() || "Member") : existing.targetLabel,
        description: body.description !== undefined ? (body.description ? String(body.description).trim() : null) : existing.description,
        questions: body.questions !== undefined ? sanitizeQuestions(body.questions) : existing.questions,
        isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : existing.isPublished,
        isDefault,
        allowDepartmentChoice: body.allowDepartmentChoice !== undefined ? Boolean(body.allowDepartmentChoice) : existing.allowDepartmentChoice,
        openAt: parsedOpenAt,
        closeAt: parsedCloseAt,
        maxApplicants: parsedMaxApplicants,
        updatedAt: new Date(),
      })
      .where(eq(recruitmentPeriod.id, periodId))
      .returning();

    const [cnt] = await db
      .select({ total: sql`count(*)::int` })
      .from(memberApplication)
      .where(eq(memberApplication.periodId, periodId));
    const applicantCount = Number(cnt?.total || 0);

    const availability = getFormAvailability(
      { ...updated, maxResponses: updated.maxApplicants },
      applicantCount
    );

    return NextResponse.json({
      success: true,
      period: {
        ...updated,
        applicantCount,
        availability,
      },
    });
  } catch (error) {
    console.error("[recruitment-periods PUT]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasAccess(session.user, "applications", "delete")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const periodId = parseInt(id, 10);
    if (isNaN(periodId)) {
      return NextResponse.json({ error: "ID periode tidak valid" }, { status: 400 });
    }

    await db.delete(recruitmentPeriod).where(eq(recruitmentPeriod.id, periodId));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[recruitment-periods DELETE]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
