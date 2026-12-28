import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { memberApplication, recruitmentPeriod } from "@/db/schema";
import { and, count, desc, eq, or, sql } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/route";
import { hasAccess } from "@/lib/permissions";
import { getFormAvailability } from "@/lib/publishUtils";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasAccess(session.user, "applications", "read") && !hasAccess(session.user, "users", "read")) {
      return NextResponse.json({ error: "Forbidden: Admin access only" }, { status: 403 });
    }

    const data = await db.query.memberApplication.findMany({
      orderBy: [desc(memberApplication.appliedAt)],
      with: {
        period: {
          columns: { id: true, title: true, slug: true, targetLabel: true },
        },
        reviewedBy: {
          columns: { id: true, name: true },
        },
      },
    });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      periodId,
      fullName,
      email,
      npm,
      faculty,
      departmentChoice1,
      departmentChoice2,
      motivation,
      answers,
    } = body;

    const cleanName = String(fullName || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanNpm = String(npm || "").trim();
    const cleanFaculty = String(faculty || "").trim();

    if (!cleanName || !cleanEmail || !cleanNpm || !cleanFaculty) {
      return NextResponse.json(
        { error: "Nama lengkap, email, NPM, dan fakultas wajib diisi." },
        { status: 400 }
      );
    }

    let targetPeriod = null;
    if (periodId) {
      const pid = parseInt(periodId, 10);
      if (isNaN(pid)) {
        return NextResponse.json({ error: "Periode pendaftaran tidak valid." }, { status: 400 });
      }
      targetPeriod = await db.query.recruitmentPeriod.findFirst({
        where: eq(recruitmentPeriod.id, pid),
      });
      if (!targetPeriod) {
        return NextResponse.json({ error: "Periode pendaftaran tidak ditemukan." }, { status: 404 });
      }
    }

    if (targetPeriod) {
      const [cnt] = await db
        .select({ total: count(memberApplication.id) })
        .from(memberApplication)
        .where(eq(memberApplication.periodId, targetPeriod.id));
      const currentCount = Number(cnt?.total || 0);

      const availability = getFormAvailability(
        { ...targetPeriod, maxResponses: targetPeriod.maxApplicants },
        currentCount
      );
      if (!availability.canSubmit) {
        return NextResponse.json(
          { error: availability.reason, availabilityState: availability.state },
          { status: 403 }
        );
      }

      // Cegah duplikat email atau NPM pada periode yang sama
      const existingDup = await db.query.memberApplication.findFirst({
        where: and(
          eq(memberApplication.periodId, targetPeriod.id),
          or(
            sql`LOWER(${memberApplication.email}) = ${cleanEmail}`,
            eq(memberApplication.npm, cleanNpm)
          )
        ),
        columns: { id: true },
      });

      if (existingDup) {
        return NextResponse.json(
          { error: "Email atau NPM Anda sudah terdaftar pada periode pendaftaran ini." },
          { status: 409 }
        );
      }

      // Validasi pilihan departemen jika diaktifkan
      if (targetPeriod.allowDepartmentChoice && !String(departmentChoice1 || "").trim()) {
        return NextResponse.json(
          { error: "Pilihan departemen/divisi pertama wajib dipilih." },
          { status: 400 }
        );
      }

      // Validasi pertanyaan dinamis wajib
      const formattedAnswers = Array.isArray(answers) ? answers : [];
      const periodQuestions = Array.isArray(targetPeriod.questions) ? targetPeriod.questions : [];
      for (const q of periodQuestions) {
        if (!q?.required) continue;
        const ans = formattedAnswers.find((a) => String(a?.questionId) === String(q.id));
        const val = ans?.answer;
        const isEmpty =
          val === undefined ||
          val === null ||
          (typeof val === "string" && val.trim() === "") ||
          (Array.isArray(val) && val.length === 0);
        if (isEmpty) {
          return NextResponse.json(
            { error: `Pertanyaan "${q.question}" wajib diisi.` },
            { status: 400 }
          );
        }
      }

      const [result] = await db
        .insert(memberApplication)
        .values({
          periodId: targetPeriod.id,
          fullName: cleanName,
          email: cleanEmail,
          npm: cleanNpm,
          faculty: cleanFaculty,
          departmentChoice1: departmentChoice1 ? String(departmentChoice1).trim() : null,
          departmentChoice2: departmentChoice2 ? String(departmentChoice2).trim() : null,
          motivation: motivation ? String(motivation).trim() : null,
          answers: formattedAnswers,
          status: "PENDING",
          appliedAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      return NextResponse.json({ success: true, application: result }, { status: 201 });
    }

    // Legacy fallback jika belum ada recruitmentPeriod sama sekali
    if (!String(motivation || "").trim()) {
      return NextResponse.json({ error: "Semua formulir wajib diisi" }, { status: 400 });
    }

    const [result] = await db
      .insert(memberApplication)
      .values({
        fullName: cleanName,
        email: cleanEmail,
        npm: cleanNpm,
        faculty: cleanFaculty,
        motivation: String(motivation).trim(),
        answers: [],
        status: "PENDING",
        appliedAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return NextResponse.json({ success: true, application: result }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
