import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { db } from "@/lib/db";
import { event } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createEventSpreadsheetAndDrive } from "@/lib/googleSheets";

export const dynamic = "force-dynamic";

export async function POST(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resolvedParams = await params;
    const eventId = parseInt(resolvedParams.id);

    const existingEvent = await db.query.event.findFirst({
      where: eq(event.id, eventId),
    });

    if (!existingEvent) {
      return NextResponse.json({ error: "Event tidak ditemukan" }, { status: 404 });
    }

    // Call Google API to create Spreadsheet and Drive Folder
    const googleAssets = await createEventSpreadsheetAndDrive(
      existingEvent.title,
      existingEvent.customQuestions || []
    );

    // Save to database
    const [updated] = await db.update(event)
      .set({
        spreadsheetId: googleAssets.spreadsheetId,
        spreadsheetUrl: googleAssets.spreadsheetUrl,
        driveFolderId: googleAssets.driveFolderId,
        driveFolderUrl: googleAssets.driveFolderUrl,
      })
      .where(eq(event.id, eventId))
      .returning();

    return NextResponse.json({
      success: true,
      event: updated,
      message: "Google Spreadsheet dan Google Drive Folder berhasil dibuat!",
    });
  } catch (error) {
    console.error("[connect-google] Error:", error);
    return NextResponse.json({
      error: error.message || "Gagal menghubungkan ke Google Sheets & Drive",
    }, { status: 500 });
  }
}

