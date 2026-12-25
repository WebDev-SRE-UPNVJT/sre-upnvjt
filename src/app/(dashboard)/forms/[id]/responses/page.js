import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { redirect, notFound } from "next/navigation";
import { hasAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { formTemplate, formSubmission } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import FormResponsesClient from "./FormResponsesClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Analitik & Rekap Jawaban | SRE Form Builder",
  description: "Ringkasan grafik, tabel detail responden, dan export Excel tanggapan formulir.",
};

export default async function FormResponsesPage({ params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    redirect("/login");
  }
  if (!hasAccess(session.user, "forms", "read")) {
    redirect("/dashboard");
  }

  const resolvedParams = await params;
  const identifier = String(resolvedParams?.id || "");
  let form = null;

  const numId = parseInt(identifier, 10);
  if (!isNaN(numId) && String(numId) === identifier) {
    form = await db.query.formTemplate.findFirst({
      where: eq(formTemplate.id, numId),
    });
  }
  if (!form) {
    form = await db.query.formTemplate.findFirst({
      where: eq(formTemplate.uuid, identifier),
    });
  }

  if (!form) {
    notFound();
  }

  const submissions = await db.query.formSubmission.findMany({
    where: eq(formSubmission.formTemplateId, form.id),
    orderBy: [desc(formSubmission.submittedAt)],
    with: {
      member: {
        columns: { id: true, name: true, email: true, npm: true },
      },
    },
  });

  const serializedForm = {
    id: form.id,
    uuid: form.uuid,
    title: form.title,
    description: form.description || "",
    questions: Array.isArray(form.questions) ? form.questions : [],
    isPublished: Boolean(form.isPublished),
    collectUserData: Boolean(form.collectUserData),
    isQuiz: Boolean(form.isQuiz),
    limitOneResponse: Boolean(form.limitOneResponse),
    openAt: form.openAt ? form.openAt.toISOString() : null,
    closeAt: form.closeAt ? form.closeAt.toISOString() : null,
    maxResponses: form.maxResponses || null,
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
  };

  const serializedSubmissions = submissions.map((s) => ({
    id: s.id,
    memberId: s.memberId,
    responderName: s.responderName || s.member?.name || "Anonim",
    responderEmail: s.responderEmail || s.member?.email || "-",
    responderNpm: s.member?.npm || "-",
    answers: Array.isArray(s.answers) ? s.answers : [],
    score: s.score ?? null,
    submittedAt: s.submittedAt ? s.submittedAt.toISOString() : null,
  }));

  return (
    <FormResponsesClient
      form={serializedForm}
      submissions={serializedSubmissions}
    />
  );
}
