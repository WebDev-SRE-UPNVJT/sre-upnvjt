import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { event, eventRegistration } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";
import { appendEventRsvpToSheet } from "@/lib/googleSheets";

export async function GET(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized: Silakan login terlebih dahulu." }, { status: 401 });
    }

    if (!hasAccess(session.user, "events", "read")) {
      return NextResponse.json({ error: "Akses ditolak: Anda tidak memiliki izin untuk melihat data pendaftaran event." }, { status: 403 });
    }

    const resolvedParams = await params;
    const eventId = parseInt(resolvedParams.id);
    const data = await db.query.eventRegistration.findMany({
      where: (t, { eq }) => eq(t.eventId, eventId),
      orderBy: [desc(eventRegistration.submittedAt)],
    });
    return NextResponse.json(data);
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

    if (!hasAccess(session.user, "events", "update")) {
      return NextResponse.json({ error: "Akses ditolak: Anda tidak memiliki izin untuk mengubah status pendaftaran event." }, { status: 403 });
    }

    const resolvedParams = await params;
    const eventId = parseInt(resolvedParams.id);
    const body = await req.json();
    const { registrationId, status } = body; // status: 'CONFIRMED' | 'REJECTED' | 'PENDING'

    if (!registrationId || !status) {
      return NextResponse.json({ error: "ID registrasi dan status wajib diisi" }, { status: 400 });
    }

    const [updated] = await db.update(eventRegistration)
      .set({ status })
      .where(and(
        eq(eventRegistration.id, parseInt(registrationId)),
        eq(eventRegistration.eventId, eventId)
      ))
      .returning();

    return NextResponse.json({ success: true, registration: updated });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req, { params }) {
  try {
    const resolvedParams = await params;
    const eventId = parseInt(resolvedParams.id);
    const body = await req.json();
    const {
      fullName,
      email,
      phone,
      institution,
      teamName,
      ticketTierId,
      ticketTierName,
      ticketPrice,
      paymentProofUrl,
      verificationData,
      customAnswers,
      notes,
      registrationType,
    } = body;

    if (!fullName || !email) {
      return NextResponse.json({ error: "Nama lengkap dan email wajib diisi" }, { status: 400 });
    }

    const targetEvent = await db.query.event.findFirst({
      where: eq(event.id, eventId),
    });

    if (!targetEvent) {
      return NextResponse.json({ error: "Event tidak ditemukan" }, { status: 404 });
    }

    // Check automatic registration deadline (DL)
    if (targetEvent.registrationDeadline) {
      const deadline = new Date(targetEvent.registrationDeadline);
      if (new Date() > deadline) {
        return NextResponse.json({
          error: "Pendaftaran untuk kegiatan ini telah ditutup karena telah melewati batas waktu (deadline)."
        }, { status: 400 });
      }
    }

    const [result] = await db.insert(eventRegistration).values({
      eventId,
      fullName: String(fullName).trim(),
      email: String(email).trim().toLowerCase(),
      phone: phone ? String(phone).trim() : null,
      institution: institution ? String(institution).trim() : null,
      teamName: teamName ? String(teamName).trim() : null,
      ticketTierId: ticketTierId || null,
      ticketTierName: ticketTierName || null,
      ticketPrice: parseInt(ticketPrice) || 0,
      paymentProofUrl: paymentProofUrl || null,
      verificationData: typeof verificationData === "object" && verificationData !== null ? verificationData : {},
      customAnswers: typeof customAnswers === "object" && customAnswers !== null ? customAnswers : {},
      notes: notes ? String(notes).trim() : null,
      registrationType: registrationType || "OPEN",
      status: "PENDING",
      submittedAt: new Date(),
    }).returning();

    // Async sync to Google Sheets if connected
    if (targetEvent?.spreadsheetId) {
      try {
        await appendEventRsvpToSheet(
          targetEvent.spreadsheetId,
          result,
          targetEvent.customQuestions || []
        );
      } catch (sheetErr) {
        console.warn("[GoogleSheets] Background append warning:", sheetErr.message);
      }
    }

    return NextResponse.json({ success: true, registration: result }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
