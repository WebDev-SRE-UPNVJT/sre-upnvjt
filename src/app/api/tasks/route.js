import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { task, taskSubmission } from "@/db/schema";
import { asc, desc, eq, or, isNull, lte } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/route";
import { parseJakartaDate } from "@/lib/dateUtils";
import { hasAccess } from "@/lib/permissions";

function parseBool(val, defaultVal = true) {
  if (val === undefined || val === null) return defaultVal;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (s === "false" || s === "0" || s === "off" || s === "no") return false;
    if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
  }
  if (typeof val === "number") return val !== 0;
  return Boolean(val);
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const canManageTasks = session?.user && (
      hasAccess(session.user, "tasks", "read") ||
      hasAccess(session.user, "tasks", "update")
    );

    const rawTasks = await db.query.task.findMany({
      where: canManageTasks
        ? undefined
        : or(isNull(task.publishedAt), lte(task.publishedAt, new Date())),
      orderBy: [asc(task.deadline)],
      with: {
        submissions: {
          columns: { id: true }
        },
        ttsCrossword: {
          columns: { id: true, title: true, slug: true, timeLimitMinutes: true, rewardXp: true }
        },
        formTemplate: {
          columns: { id: true, uuid: true, title: true }
        },
        prerequisiteTask: {
          columns: { id: true, title: true }
        },
        pptModule: {
          columns: { id: true, slug: true, title: true, coverImageUrl: true }
        }
      }
    });

    const tasks = rawTasks.map(t => ({
      id: t.id,
      title: t.title,
      introduction: t.introduction || "",
      instructions: t.instructions || "",
      submissionGuidelines: t.submissionGuidelines || "",
      rewardXp: t.rewardXp,
      category: t.category || "MAIN",
      isRequired: parseBool(t.isRequired, true),
      publishedAt: t.publishedAt,
      deadline: t.deadline,
      folderId: t.folderId,
      spreadsheetId: t.spreadsheetId,
      spreadsheetUrl: t.spreadsheetUrl,
      maxUploadSizeMb: t.maxUploadSizeMb,
      allowMultipleFiles: parseBool(t.allowMultipleFiles, false),
      submissionType: t.submissionType,
      formTemplateId: t.formTemplateId,
      ttsCrosswordId: t.ttsCrosswordId,
      pptModuleId: t.pptModuleId,
      ttsScoringMode: t.ttsScoringMode || "COMPLETION",
      formScoringMode: t.formScoringMode || "COMPLETION",
      enableSpeedBonus: parseBool(t.enableSpeedBonus, true),
      allowLateSubmission: parseBool(t.allowLateSubmission, true),
      ttsCrossword: t.ttsCrossword,
      formTemplate: t.formTemplate,
      prerequisiteTaskId: t.prerequisiteTaskId,
      prerequisiteTask: t.prerequisiteTask,
      pptModule: t.pptModule,
      createdById: t.createdById,
      createdAt: t.createdAt,
      submissionCount: t.submissions?.length || 0,
    }));

    return NextResponse.json(tasks);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      title,
      introduction,
      instructions,
      submissionGuidelines,
      rewardXp,
      category,
      isRequired,
      publishedAt,
      deadline,
      folderId,
      submissionType,
      formTemplateId,
      ttsCrosswordId,
      pptModuleId,
      ttsScoringMode,
      formScoringMode,
      prerequisiteTaskId,
      maxUploadSizeMb,
      allowMultipleFiles,
      enableSpeedBonus,
      allowLateSubmission,
      createSpreadsheet,
    } = body;

    if (!title || !deadline || (!instructions && !introduction && !submissionGuidelines)) {
      return NextResponse.json({ error: "Judul, rincian instruksi/tugas, dan tenggat waktu wajib diisi" }, { status: 400 });
    }

    const parsedDeadline = parseJakartaDate(deadline);
    const parsedPublishedAt = publishedAt ? parseJakartaDate(publishedAt) : null;
    if (parsedPublishedAt && parsedDeadline && parsedPublishedAt >= parsedDeadline) {
      return NextResponse.json(
        { error: "Jadwal rilis ke member harus lebih awal dari tenggat waktu (deadline)." },
        { status: 400 }
      );
    }

    let spreadsheetId = body.spreadsheetId || null;
    let spreadsheetUrl = body.spreadsheetUrl || null;

    if (createSpreadsheet && !spreadsheetId) {
      try {
        let formQuestions = [];
        if (formTemplateId) {
          const { formTemplate } = await import("@/db/schema");
          const formRec = await db.query.formTemplate.findFirst({
            where: eq(formTemplate.id, parseInt(formTemplateId)),
          });
          if (formRec && Array.isArray(formRec.questions)) {
            formQuestions = formRec.questions;
          }
        }

        const { createTaskSpreadsheet } = await import("@/lib/googleSheets");
        const sheetRes = await createTaskSpreadsheet(title, formQuestions);
        spreadsheetId = sheetRes.spreadsheetId;
        spreadsheetUrl = sheetRes.spreadsheetUrl;

        // Sync to formTemplate as well if linked
        if (formTemplateId && spreadsheetId) {
          const { formTemplate } = await import("@/db/schema");
          await db.update(formTemplate)
            .set({ spreadsheetId, spreadsheetUrl })
            .where(eq(formTemplate.id, parseInt(formTemplateId)));
        }
      } catch (sheetErr) {
        console.warn("[Tasks POST] Failed to auto-create Google Spreadsheet:", sheetErr.message);
      }
    }

    const [result] = await db.insert(task).values({
      title,
      introduction: introduction || null,
      instructions: instructions || null,
      submissionGuidelines: submissionGuidelines || null,
      rewardXp: rewardXp ? parseInt(rewardXp) : 0,
      category: category ? String(category).toUpperCase() : "MAIN",
      isRequired: isRequired !== undefined ? parseBool(isRequired, true) : true,
      formTemplateId: formTemplateId ? parseInt(formTemplateId) : null,
      ttsCrosswordId: ttsCrosswordId ? parseInt(ttsCrosswordId) : null,
      pptModuleId: pptModuleId ? parseInt(pptModuleId) : null,
      ttsScoringMode: ttsScoringMode ? String(ttsScoringMode).toUpperCase() : "COMPLETION",
      formScoringMode: formScoringMode ? String(formScoringMode).toUpperCase() : "COMPLETION",
      prerequisiteTaskId: (category === "SIDE" && prerequisiteTaskId) ? parseInt(prerequisiteTaskId) : null,
      publishedAt: parsedPublishedAt,
      deadline: parsedDeadline,
      enableSpeedBonus: parseBool(enableSpeedBonus, true),
      allowLateSubmission: parseBool(allowLateSubmission, true),
      folderId: folderId ? String(folderId).trim() : null,
      spreadsheetId,
      spreadsheetUrl,
      submissionType: submissionType || "FILE",
      maxUploadSizeMb: maxUploadSizeMb ? parseInt(maxUploadSizeMb) : 10,
      allowMultipleFiles: parseBool(allowMultipleFiles, false),
      createdById: session.user.id,
    }).returning();

    return NextResponse.json({ success: true, task: { ...result, submissionCount: 0 } }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
