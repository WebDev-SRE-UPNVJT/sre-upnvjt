import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { memberApplication } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import { hasAccess } from "@/lib/permissions";

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasAccess(session.user, "applications", "update") && !hasAccess(session.user, "users", "update")) {
      return NextResponse.json({ error: "Forbidden: Admin access only" }, { status: 403 });
    }

    const resolvedParams = await params;
    const id = parseInt(resolvedParams.id, 10);
    if (isNaN(id)) {
      return NextResponse.json({ error: "ID pendaftaran tidak valid" }, { status: 400 });
    }

    const body = await req.json();
    const { status, reviewNotes } = body; // PENDING | APPROVED | REJECTED

    if (!status || !["PENDING", "APPROVED", "REJECTED"].includes(status)) {
      return NextResponse.json({ error: "Status peninjauan tidak valid" }, { status: 400 });
    }

    const [updated] = await db
      .update(memberApplication)
      .set({
        status,
        reviewNotes: reviewNotes !== undefined ? (reviewNotes ? String(reviewNotes).trim() : null) : undefined,
        reviewedById: parseInt(session.user.id, 10) || null,
        updatedAt: new Date(),
      })
      .where(eq(memberApplication.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Data pendaftaran tidak ditemukan" }, { status: 404 });
    }

    const fullRecord = await db.query.memberApplication.findFirst({
      where: eq(memberApplication.id, id),
      with: {
        period: { columns: { id: true, title: true, slug: true, targetLabel: true } },
        reviewedBy: { columns: { id: true, name: true } },
      },
    });

    return NextResponse.json({ success: true, application: fullRecord || updated });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
