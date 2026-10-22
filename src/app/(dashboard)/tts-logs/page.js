import React from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { redirect } from "next/navigation";
import { hasAccess } from "@/lib/permissions";
import { getTTSLogsData } from "@/app/actions/ttsLogActions";
import TTSLogsClient from "./TTSLogsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Log TTS & Monitoring Mentoring | SRE Portal",
  description: "Rekap forensik percobaan jawaban teka-teki silang, detail kesalahan per kata, dan evaluasi kelompok mentoring SRE.",
};

export default async function TTSLogsPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const roleName = (session.user.roleName || "").toUpperCase();
  const canAccess =
    hasAccess(session.user, "tts_logs", "read") ||
    hasAccess(session.user, "tts", "read") ||
    roleName.includes("MENTOR") ||
    roleName === "SUPER_ADMIN";

  if (!canAccess) {
    redirect("/dashboard?error=unauthorized");
  }

  const result = await getTTSLogsData();

  if (!result.success) {
    return (
      <div className="p-8 text-center text-rose-500 font-bold">
        Gagal memuat data Log TTS: {result.error}
      </div>
    );
  }

  return (
    <TTSLogsClient
      initialData={result.data}
      currentUser={session.user}
    />
  );
}
