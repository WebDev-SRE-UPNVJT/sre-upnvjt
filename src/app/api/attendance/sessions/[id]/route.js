import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { attendanceSession, attendance } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";

export async function PUT(req, { params }) {
  try {
    const sessionUser = await getServerSession(authOptions);
    if (!sessionUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canUpdate =
      hasAccess(sessionUser.user, "attendance", "update") ||
      sessionUser.user.roleName === "SUPER_ADMIN" ||
      sessionUser.user.roleName === "ADMIN";

    if (!canUpdate) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki izin untuk mengubah sesi absensi." },
        { status: 403 }
      );
    }

    const p = await params;
    const id = parseInt(p.id);
    const body = await req.json();
    const { title, description, date, startTime, endTime, token, isActive } = body;

    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (date !== undefined) updateData.date = new Date(date);
    if (startTime !== undefined) updateData.startTime = startTime ? new Date(startTime) : null;
    if (endTime !== undefined) updateData.endTime = endTime ? new Date(endTime) : null;
    if (token !== undefined) updateData.token = token || null;
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);

    await db.update(attendanceSession)
      .set(updateData)
      .where(eq(attendanceSession.id, id));

    const updated = await db.query.attendanceSession.findFirst({
      where: eq(attendanceSession.id, id),
      with: {
        createdBy: { columns: { id: true, name: true } },
      },
    });

    return NextResponse.json({ success: true, session: updated });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const sessionUser = await getServerSession(authOptions);
    if (!sessionUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canDelete =
      hasAccess(sessionUser.user, "attendance", "delete") ||
      sessionUser.user.roleName === "SUPER_ADMIN" ||
      sessionUser.user.roleName === "ADMIN";

    if (!canDelete) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki izin untuk menghapus sesi absensi." },
        { status: 403 }
      );
    }

    const p = await params;
    const id = parseInt(p.id);

    // Delete dependent attendance records first
    await db.delete(attendance).where(eq(attendance.sessionId, id));
    // Delete session
    await db.delete(attendanceSession).where(eq(attendanceSession.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
