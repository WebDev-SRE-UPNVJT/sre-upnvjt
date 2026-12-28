import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { recruitmentPeriod, memberApplication } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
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
  return rawQuestions.map((q, idx) => ({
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
  })).filter((q) => q.question.length > 0);
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const isPublic = searchParams.get("public") === "1";

    if (!isPublic) {
      const session = await getServerSession(authOptions);
      if (!session?.user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!hasAccess(session.user, "applications", "read")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const periods = await db.query.recruitmentPeriod.findMany({
      where: isPublic ? eq(recruitmentPeriod.isPublished, true) : undefined,
      orderBy: [desc(recruitmentPeriod.isDefault), desc(recruitmentPeriod.createdAt)],
    });

    const counts = await db
      .select({
        periodId: memberApplication.periodId,
        total: sql`count(*)::int`,
      })
      .from(memberApplication)
      .groupBy(memberApplication.periodId);

    const countMap = new Map(counts.map((c) => [c.periodId, Number(c.total || 0)]));

    const enriched = periods.map((p) => {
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

    return NextResponse.json(enriched);
  } catch (error) {
    console.error("[recruitment-periods GET]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasAccess(session.user, "applications", "create") && !hasAccess(session.user, "applications", "update")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const title = String(body.title || "").trim();
    const targetLabel = String(body.targetLabel || "Member").trim() || "Member";
    const description = body.description ? String(body.description).trim() : null;
    const isPublished = body.isPublished !== undefined ? Boolean(body.isPublished) : true;
    const isDefault = Boolean(body.isDefault);
    const allowDepartmentChoice = Boolean(body.allowDepartmentChoice);

    if (!title) {
      return NextResponse.json({ error: "Judul periode pendaftaran wajib diisi." }, { status: 400 });
    }

    let slug = slugify(body.slug || title);
    if (!slug) {
      slug = `oprec-${Date.now()}`;
    }

    const existingSlug = await db.query.recruitmentPeriod.findFirst({
      where: eq(recruitmentPeriod.slug, slug),
      columns: { id: true },
    });
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const parsedOpenAt = body.openAt ? parseJakartaDate(body.openAt) : null;
    const parsedCloseAt = body.closeAt ? parseJakartaDate(body.closeAt) : null;

    if (parsedOpenAt && parsedCloseAt && parsedOpenAt >= parsedCloseAt) {
      return NextResponse.json(
        { error: "Jadwal tutup harus lebih lambat dari jadwal buka." },
        { status: 400 }
      );
    }

    let parsedMaxApplicants = null;
    if (body.maxApplicants !== undefined && body.maxApplicants !== null && String(body.maxApplicants).trim() !== "") {
      const n = parseInt(body.maxApplicants, 10);
      if (isNaN(n) || n <= 0) {
        return NextResponse.json({ error: "Kuota pendaftar harus lebih dari 0." }, { status: 400 });
      }
      parsedMaxApplicants = n;
    }

    if (isDefault) {
      await db.update(recruitmentPeriod).set({ isDefault: false });
    }

    const questions = sanitizeQuestions(body.questions);

    const [created] = await db
      .insert(recruitmentPeriod)
      .values({
        slug,
        title,
        targetLabel,
        description,
        questions,
        isPublished,
        isDefault,
        allowDepartmentChoice,
        openAt: parsedOpenAt,
        closeAt: parsedCloseAt,
        maxApplicants: parsedMaxApplicants,
        createdById: parseInt(session.user.id, 10) || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    const availability = getFormAvailability(
      { ...created, maxResponses: created.maxApplicants },
      0
    );

    return NextResponse.json(
      {
        success: true,
        period: {
          ...created,
          applicantCount: 0,
          availability,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[recruitment-periods POST]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
