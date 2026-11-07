import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { attendanceSession } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";

export async function GET() {
  try {
    const sessionUser = await getServerSession(authOptions);
    if (!sessionUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const hasAdminAccess =
      hasAccess(sessionUser.user, "attendance", "read") && (
        hasAccess(sessionUser.user, "attendance", "update") ||
        hasAccess(sessionUser.user, "attendance", "create") ||
        sessionUser.user.roleName === "SUPER_ADMIN" ||
        sessionUser.user.roleName === "ADMIN"
      );

    const sessions = await db.query.attendanceSession.findMany({
      orderBy: [desc(attendanceSession.date)],
      with: {
        createdBy: { columns: { id: true, name: true } },
      },
    });

    // Strip verification token for regular members to prevent remote attendance forgery
    const safeSessions = sessions.map((sess) => {
      if (hasAdminAccess) return sess;
      const { token, ...safe } = sess;
      return safe;
    });

    return NextResponse.json({ success: true, sessions: safeSessions });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const sessionUser = await getServerSession(authOptions);
    if (!sessionUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canCreate =
      hasAccess(sessionUser.user, "attendance", "create") ||
      sessionUser.user.roleName === "SUPER_ADMIN" ||
      sessionUser.user.roleName === "ADMIN";

    if (!canCreate) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki izin untuk membuat sesi absensi." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { title, description, date, startTime, endTime, token, isActive = true } = body;

    if (!title || !date) {
      return NextResponse.json({ error: "Judul sesi dan tanggal wajib diisi" }, { status: 400 });
    }

    const [newSession] = await db.insert(attendanceSession).values({
      title,
      description: description || null,
      date: new Date(date),
      startTime: startTime ? new Date(startTime) : null,
      endTime: endTime ? new Date(endTime) : null,
      token: token || null,
      isActive: Boolean(isActive),
      createdById: parseInt(sessionUser.user.id),
    }).returning();

    const fullSession = await db.query.attendanceSession.findFirst({
      where: eq(attendanceSession.id, newSession.id),
      with: {
        createdBy: { columns: { id: true, name: true } },
      },
    });

    return NextResponse.json({ success: true, session: fullSession }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
