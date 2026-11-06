import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { event } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/route";
import { parseJakartaDate } from "@/lib/dateUtils";
import { slugify } from "@/lib/slugify";

export async function GET() {
  try {
    const data = await db.query.event.findMany({
      orderBy: [desc(event.eventDate)],
    });
    return NextResponse.json(data);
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

    // Auto-generate unique slug
    let baseSlug = slugify(slug) || slugify(title) || `event-${Date.now()}`;
    let finalSlug = baseSlug;
    let counter = 1;

    while (true) {
      const existing = await db.query.event.findFirst({
        where: eq(event.slug, finalSlug),
      });
      if (!existing) break;
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const [result] = await db.insert(event).values({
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
      spreadsheetId: spreadsheetId || null,
      spreadsheetUrl: spreadsheetUrl || null,
      driveFolderId: driveFolderId || null,
      driveFolderUrl: driveFolderUrl || null,
    }).returning();

    return NextResponse.json({ success: true, event: result }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
