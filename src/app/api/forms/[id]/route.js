import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { formTemplate, formSubmission } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createFormSpreadsheet, createFormDriveFolder, syncFormSpreadsheetHeaders } from '@/lib/googleSheets';
import { clampMaxUploadMb } from '@/lib/fileValidation';
import { parseJakartaDate } from '@/lib/dateUtils';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
  try {
    const resolvedParams = await params;
    const formId = parseInt(resolvedParams?.id, 10);
    
    if (isNaN(formId)) {
      return NextResponse.json({ error: 'Invalid form ID' }, { status: 400 });
    }

    const form = await db.query.formTemplate.findFirst({
      where: eq(formTemplate.id, formId),
      with: {
        createdBy: {
          columns: { id: true, name: true, email: true },
        },
        submissions: true,
      },
    });

    if (!form) {
      return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json({
      ...form,
      spreadsheetUrl:
        form.spreadsheetUrl ||
        (form.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${form.spreadsheetId}/edit`
          : null),
      driveFolderUrl:
        form.driveFolderUrl ||
        (form.driveFolderId
          ? `https://drive.google.com/drive/folders/${form.driveFolderId}`
          : null),
      submissionCount: form.submissions?.length || 0,
    }, {
      headers: {
        'Cache-Control': 'no-store, max-age=0, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Error fetching form details:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolvedParams = await params;
    const formId = parseInt(resolvedParams?.id, 10);

    if (isNaN(formId)) {
      return NextResponse.json({ error: 'Invalid form ID' }, { status: 400 });
    }

    const body = await req.json();
    const {
      title,
      description,
      questions,
      isPublished,
      collectUserData,
      isQuiz,
      limitOneResponse,
      openAt,
      closeAt,
      maxResponses,
      createSpreadsheet,
      successMessage,
    } = body;

    const parsedOpenAt = openAt !== undefined ? (openAt ? parseJakartaDate(openAt) : null) : undefined;
    const parsedCloseAt = closeAt !== undefined ? (closeAt ? parseJakartaDate(closeAt) : null) : undefined;

    if (parsedOpenAt && parsedCloseAt && parsedOpenAt >= parsedCloseAt) {
      return NextResponse.json(
        { error: 'Jadwal buka formulir harus lebih awal dari jadwal tutup.' },
        { status: 400 }
      );
    }

    let parsedMaxResponses = undefined;
    if (maxResponses !== undefined) {
      if (maxResponses === '' || maxResponses === null) {
        parsedMaxResponses = null;
      } else {
        const n = parseInt(maxResponses, 10);
        parsedMaxResponses = Number.isFinite(n) && n > 0 ? n : null;
      }
    }

    let spreadsheetId = body.spreadsheetId;
    let spreadsheetUrl = body.spreadsheetUrl;
    let driveFolderId = body.driveFolderId;
    let driveFolderUrl = body.driveFolderUrl;

    const normalizedQuestions = Array.isArray(questions)
      ? questions.map((q) =>
          q && q.type === 'file'
            ? { ...q, maxSizeMb: clampMaxUploadMb(q.maxSizeMb) }
            : q
        )
      : undefined;

    const hasFileUpload = Array.isArray(normalizedQuestions) && normalizedQuestions.some((q) => q && q.type === 'file');

    // Jika diminta buat Google Spreadsheet dan belum ada
    if (createSpreadsheet && !spreadsheetId) {
      try {
        const sheetRes = await createFormSpreadsheet(title, questions, {
          collectUserData: Boolean(collectUserData),
          isQuiz: Boolean(isQuiz),
        });
        spreadsheetId = sheetRes.spreadsheetId;
        spreadsheetUrl = sheetRes.spreadsheetUrl;
      } catch (sheetErr) {
        console.error('Failed to create Google Spreadsheet for form:', sheetErr);
      }
    }

    // Jika ada soal upload file dan belum memiliki folder Drive
    if (hasFileUpload && !driveFolderId) {
      try {
        const folderRes = await createFormDriveFolder(title);
        driveFolderId = folderRes.folderId;
        driveFolderUrl = folderRes.folderUrl;
      } catch (folderErr) {
        console.error('Failed to create Google Drive folder for form:', folderErr);
      }
    }

    const updateData = {
      updatedAt: new Date(),
    };

    if (title !== undefined) updateData.title = title.trim();
    if (description !== undefined) updateData.description = description?.trim() || null;
    if (normalizedQuestions !== undefined) updateData.questions = normalizedQuestions;
    if (isPublished !== undefined) updateData.isPublished = Boolean(isPublished);
    if (collectUserData !== undefined) updateData.collectUserData = Boolean(collectUserData);
    if (isQuiz !== undefined) updateData.isQuiz = Boolean(isQuiz);
    if (limitOneResponse !== undefined) updateData.limitOneResponse = Boolean(limitOneResponse);
    if (parsedOpenAt !== undefined) updateData.openAt = parsedOpenAt;
    if (parsedCloseAt !== undefined) updateData.closeAt = parsedCloseAt;
    if (parsedMaxResponses !== undefined) updateData.maxResponses = parsedMaxResponses;
    if (spreadsheetId !== undefined) updateData.spreadsheetId = spreadsheetId;
    if (spreadsheetUrl !== undefined) updateData.spreadsheetUrl = spreadsheetUrl;
    if (driveFolderId !== undefined) updateData.driveFolderId = driveFolderId;
    if (driveFolderUrl !== undefined) updateData.driveFolderUrl = driveFolderUrl;
    if (successMessage !== undefined) updateData.successMessage = successMessage;

    const [updatedForm] = await db.update(formTemplate)
      .set(updateData)
      .where(eq(formTemplate.id, formId))
      .returning();

    if (!updatedForm) {
      return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 });
    }

    // Sinkronkan susunan header Google Spreadsheet jika form terhubung dengan Spreadsheet
    if (updatedForm.spreadsheetId) {
      syncFormSpreadsheetHeaders(
        updatedForm.spreadsheetId,
        updatedForm.title,
        updatedForm.questions || [],
        {
          collectUserData: Boolean(updatedForm.collectUserData),
          isQuiz: Boolean(updatedForm.isQuiz),
        }
      ).catch((sheetSyncErr) => {
        console.error('[Forms] Failed to sync spreadsheet headers on form update:', sheetSyncErr);
      });
    }

    return NextResponse.json(updatedForm);
  } catch (error) {
    console.error('Error updating form:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const formId = parseInt(id, 10);

    const [deletedForm] = await db.delete(formTemplate)
      .where(eq(formTemplate.id, formId))
      .returning();

    if (!deletedForm) {
      return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json({ success: true, deletedForm });
  } catch (error) {
    console.error('Error deleting form:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
