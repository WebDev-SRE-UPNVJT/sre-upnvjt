import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { recruitmentPeriod, memberApplication } from "@/db/schema";
import { eq, count } from "drizzle-orm";
import { createFormDriveFolder, uploadFormFileToDrive } from "@/lib/googleSheets";
import { validateFileRules, MAX_VERCEL_UPLOAD_MB } from "@/lib/fileValidation";
import { getFormAvailability } from "@/lib/publishUtils";

export const dynamic = "force-dynamic";

export async function POST(req, { params }) {
  try {
    const { id } = await params;
    const numId = parseInt(id, 10);
    const period = !isNaN(numId)
      ? await db.query.recruitmentPeriod.findFirst({ where: eq(recruitmentPeriod.id, numId) })
      : await db.query.recruitmentPeriod.findFirst({ where: eq(recruitmentPeriod.slug, String(id)) });

    if (!period) {
      return NextResponse.json({ error: "Periode pendaftaran tidak ditemukan" }, { status: 404 });
    }

    let currentCount = 0;
    if (period.maxApplicants && Number(period.maxApplicants) > 0) {
      const [cnt] = await db
        .select({ total: count(memberApplication.id) })
        .from(memberApplication)
        .where(eq(memberApplication.periodId, period.id));
      currentCount = Number(cnt?.total || 0);
    }

    const availability = getFormAvailability(
      { ...period, maxResponses: period.maxApplicants },
      currentCount
    );
    if (!availability.canSubmit) {
      return NextResponse.json(
        { error: availability.reason, availabilityState: availability.state },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const questionId = formData.get("questionId");

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "File tidak ditemukan atau tidak valid" }, { status: 400 });
    }

    const targetQuestion =
      questionId && Array.isArray(period.questions)
        ? period.questions.find((q) => String(q?.id) === String(questionId))
        : null;

    const validation = targetQuestion
      ? validateFileRules(file, targetQuestion.allowedTypes, targetQuestion.maxSizeMb)
      : validateFileRules(file, ["all"], MAX_VERCEL_UPLOAD_MB);

    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    let folderId = period.driveFolderId;
    let folderUrl = period.driveFolderUrl;

    if (!folderId) {
      try {
        const createdFolder = await createFormDriveFolder(`Oprec - ${period.title}`);
        folderId = createdFolder.folderId;
        folderUrl = createdFolder.folderUrl;

        await db
          .update(recruitmentPeriod)
          .set({
            driveFolderId: folderId,
            driveFolderUrl: folderUrl,
            updatedAt: new Date(),
          })
          .where(eq(recruitmentPeriod.id, period.id));
      } catch (folderErr) {
        console.error("Failed to create Drive folder for recruitment:", folderErr);
      }
    }

    const uploaded = await uploadFormFileToDrive({
      file,
      folderId,
    });

    return NextResponse.json({
      success: true,
      file: {
        id: uploaded.fileId,
        name: file.name,
        url: uploaded.webViewLink,
        size: uploaded.fileSize,
      },
    });
  } catch (error) {
    console.error("[recruitment upload POST]", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengunggah berkas ke Google Drive" },
      { status: 500 }
    );
  }
}
