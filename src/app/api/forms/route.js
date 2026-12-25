import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { formTemplate, formSubmission } from '@/db/schema';
import { eq, desc, count } from 'drizzle-orm';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createFormSpreadsheet, createFormDriveFolder } from '@/lib/googleSheets';
import { clampMaxUploadMb } from '@/lib/fileValidation';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const forms = await db.query.formTemplate.findMany({
      orderBy: [desc(formTemplate.createdAt)],
      with: {
        submissions: {
          columns: { id: true },
        },
      },
    });

    const formattedForms = forms.map((f) => ({
      ...f,
      spreadsheetUrl:
        f.spreadsheetUrl ||
        (f.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${f.spreadsheetId}/edit`
          : null),
      driveFolderUrl:
        f.driveFolderUrl ||
        (f.driveFolderId
          ? `https://drive.google.com/drive/folders/${f.driveFolderId}`
          : null),
      submissionCount: f.submissions?.length || 0,
    }));

    return NextResponse.json(formattedForms, {
      headers: {
        'Cache-Control': 'no-store, max-age=0, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Error fetching forms:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = parseInt(session.user.id, 10);

    const body = await req.json();
    const {
      title,
      description,
      questions = [],
      isPublished = true,
      collectUserData = false,
      isQuiz = false,
      limitOneResponse = false,
      createSpreadsheet = false,
      successMessage = 'Tanggapan Anda telah berhasil direkam.',
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: 'Judul form wajib diisi' }, { status: 400 });
    }

    let spreadsheetId = body.spreadsheetId || null;
    let spreadsheetUrl = body.spreadsheetUrl || null;
    let driveFolderId = body.driveFolderId || null;
    let driveFolderUrl = body.driveFolderUrl || null;

    const normalizedQuestions = Array.isArray(questions)
      ? questions.map((q) =>
          q && q.type === 'file'
            ? { ...q, maxSizeMb: clampMaxUploadMb(q.maxSizeMb) }
            : q
        )
      : [];

    const hasFileUpload = normalizedQuestions.some((q) => q && q.type === 'file');

    // Otomatis buat Google Spreadsheet jika opsi diaktifkan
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

    // Otomatis buat Folder Google Drive jika terdapat tipe soal upload file atau auto-create aktif
    if ((hasFileUpload || createSpreadsheet) && !driveFolderId) {
      try {
        const folderRes = await createFormDriveFolder(title);
        driveFolderId = folderRes.folderId;
        driveFolderUrl = folderRes.folderUrl;
      } catch (folderErr) {
        console.error('Failed to create Google Drive folder for form:', folderErr);
      }
    }

    const [newForm] = await db.insert(formTemplate).values({
      uuid: crypto.randomUUID(),
      title: title.trim(),
      description: description?.trim() || null,
      questions: normalizedQuestions,
      isPublished: Boolean(isPublished),
      collectUserData: Boolean(collectUserData),
      isQuiz: Boolean(isQuiz),
      limitOneResponse: Boolean(limitOneResponse),
      spreadsheetId,
      spreadsheetUrl,
      driveFolderId,
      driveFolderUrl,
      successMessage: successMessage || 'Tanggapan Anda telah berhasil direkam.',
      createdById: userId,
    }).returning();

    return NextResponse.json(newForm, { status: 201 });
  } catch (error) {
    console.error('Error creating form:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
