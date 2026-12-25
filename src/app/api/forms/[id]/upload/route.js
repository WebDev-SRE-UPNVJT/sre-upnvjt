import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { formTemplate, formSubmission } from '@/db/schema';
import { eq, count } from 'drizzle-orm';
import { createFormDriveFolder, uploadFormFileToDrive } from '@/lib/googleSheets';
import { validateFileRules, MAX_VERCEL_UPLOAD_MB } from '@/lib/fileValidation';
import { getFormAvailability } from '@/lib/publishUtils';

export const dynamic = 'force-dynamic';

export async function POST(req, { params }) {
  try {
    const { id } = await params;
    let form = await db.query.formTemplate.findFirst({
      where: eq(formTemplate.uuid, String(id)),
    });

    if (!form) {
      const numId = parseInt(id, 10);
      if (!isNaN(numId)) {
        form = await db.query.formTemplate.findFirst({
          where: eq(formTemplate.id, numId),
        });
      }
    }

    if (!form) {
      return NextResponse.json({ error: 'Formulir tidak ditemukan' }, { status: 404 });
    }

    const formId = form.id;

    let currentSubmissionCount = 0;
    if (form.maxResponses && Number(form.maxResponses) > 0) {
      const [cnt] = await db
        .select({ total: count(formSubmission.id) })
        .from(formSubmission)
        .where(eq(formSubmission.formTemplateId, formId));
      currentSubmissionCount = Number(cnt?.total || 0);
    }

    const availability = getFormAvailability(form, currentSubmissionCount);
    if (!availability.canSubmit) {
      return NextResponse.json(
        { error: availability.reason, availabilityState: availability.state },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const questionId = formData.get('questionId');

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'File tidak ditemukan atau tidak valid' }, { status: 400 });
    }

    // Validasi aturan soal (format berkas & batas ukuran maksimal 4 MB sesuai ketentuan Vercel)
    const targetQuestion =
      questionId && Array.isArray(form.questions)
        ? form.questions.find((q) => String(q?.id) === String(questionId))
        : null;
    const validation = targetQuestion
      ? validateFileRules(file, targetQuestion.allowedTypes, targetQuestion.maxSizeMb)
      : validateFileRules(file, ['all'], MAX_VERCEL_UPLOAD_MB);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // Pastikan folder Google Drive untuk form ini sudah ada
    let folderId = form.driveFolderId;
    let folderUrl = form.driveFolderUrl;

    if (!folderId) {
      try {
        const createdFolder = await createFormDriveFolder(form.title);
        folderId = createdFolder.folderId;
        folderUrl = createdFolder.folderUrl;

        await db
          .update(formTemplate)
          .set({
            driveFolderId: folderId,
            driveFolderUrl: folderUrl,
            updatedAt: new Date(),
          })
          .where(eq(formTemplate.id, formId));
      } catch (folderErr) {
        console.error('Failed to create Drive folder on demand:', folderErr);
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
    console.error('Error handling form file upload:', error);
    return NextResponse.json(
      { error: error.message || 'Gagal mengunggah file ke Google Drive' },
      { status: 500 }
    );
  }
}
