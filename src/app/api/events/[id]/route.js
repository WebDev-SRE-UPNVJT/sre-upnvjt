import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { event, eventRegistration } from "@/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import { parseJakartaDate } from "@/lib/dateUtils";
import { slugify } from "@/lib/slugify";

export async function GET(req, { params }) {
  try {
    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id);
    const item = await db.query.event.findFirst({
      where: eq(event.id, id),
    });

    if (!item) {
      return NextResponse.json({ error: "Event tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json(item);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id);
    const body = await req.json();
    const {
      title,
      slug,
      description,
      bannerUrl,
      eventDate,
      location,
      category,
      registrationDeadline,
      registrationType,
      isPaid,
      pricingTiers,
      paymentInstructions,
      paymentQrUrl,
      customQuestions,
      spreadsheetId,
      spreadsheetUrl,
      driveFolderId,
      driveFolderUrl,
    } = body;

    if (!title || !eventDate) {
      return NextResponse.json({ error: "Judul dan tanggal event wajib diisi" }, { status: 400 });
    }

    const existing = await db.query.event.findFirst({ where: eq(event.id, id) });
    if (!existing) {
      return NextResponse.json({ error: "Event tidak ditemukan" }, { status: 404 });
    }

    if (bannerUrl !== undefined && existing.bannerUrl && existing.bannerUrl !== bannerUrl) {
      try {
        const { deleteFromR2 } = await import("@/lib/r2");
        await deleteFromR2(existing.bannerUrl);
      } catch (r2Err) {
        console.warn("Failed to delete old event banner from R2:", r2Err);
      }
    }

    // Unique slug calculation
    let finalSlug = slugify(slug) || slugify(title) || existing.slug || `event-${id}`;
    let counter = 1;
    let baseSlug = finalSlug;

    while (true) {
      const conflict = await db.query.event.findFirst({
        where: and(eq(event.slug, finalSlug), ne(event.id, id)),
      });
      if (!conflict) break;
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const [updated] = await db.update(event)
      .set({
        title,
        slug: finalSlug,
        description: description || null,
        bannerUrl: bannerUrl || null,
        eventDate: parseJakartaDate(eventDate),
        location: location || null,
        category: category ? category.trim().toUpperCase() : null,
        registrationDeadline: registrationDeadline ? parseJakartaDate(registrationDeadline) : null,
        registrationType: registrationType || "OPEN",
        isPaid: Boolean(isPaid),
        pricingTiers: Array.isArray(pricingTiers) ? pricingTiers : [],
        paymentInstructions: paymentInstructions || null,
        paymentQrUrl: paymentQrUrl || null,
        customQuestions: Array.isArray(customQuestions) ? customQuestions : [],
        spreadsheetId: spreadsheetId !== undefined ? spreadsheetId : existing.spreadsheetId,
        spreadsheetUrl: spreadsheetUrl !== undefined ? spreadsheetUrl : existing.spreadsheetUrl,
        driveFolderId: driveFolderId !== undefined ? driveFolderId : existing.driveFolderId,
        driveFolderUrl: driveFolderUrl !== undefined ? driveFolderUrl : existing.driveFolderUrl,
      })
      .where(eq(event.id, id))
      .returning();

    return NextResponse.json({ success: true, event: updated });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id);
    const existing = await db.query.event.findFirst({ where: eq(event.id, id) });

    if (existing?.bannerUrl) {
      try {
        const { deleteFromR2 } = await import("@/lib/r2");
        await deleteFromR2(existing.bannerUrl);
      } catch (r2Err) {
        console.warn("Failed to delete event banner from R2:", r2Err);
      }
    }

    // Delete registrations first (FK constraint)
    await db.delete(eventRegistration).where(eq(eventRegistration.eventId, id));
    await db.delete(event).where(eq(event.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
