import React from "react";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPublicRecruitmentData } from "@/lib/recruitmentData";
import JoinClient, { RecruitmentPeriodSelector } from "./JoinClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pendaftaran & Open Recruitment | SRE UPNVJT",
  description: "Portal pendaftaran Member, Staff, Director, dan Panitia SRE UPNVJT.",
};

export default async function JoinPage() {
  const [{ periods, departmentOptions }, session] = await Promise.all([
    getPublicRecruitmentData(),
    getServerSession(authOptions),
  ]);

  const openPeriods = periods.filter((p) => p.availability?.state === "OPEN");
  const prefillUser = session?.user
    ? { name: session.user.name || "", email: session.user.email || "", npm: session.user.npm || "" }
    : null;

  // Jika lebih dari 1 jalur sedang dibuka, tampilkan halaman pemilih jalur
  if (openPeriods.length > 1) {
    return <RecruitmentPeriodSelector periods={periods} />;
  }

  // Jika tepat 1 jalur dibuka, langsung tampilkan formulirnya
  if (openPeriods.length === 1) {
    return (
      <JoinClient
        period={openPeriods[0]}
        departmentOptions={departmentOptions}
        prefillUser={prefillUser}
        hasMultipleOpen={false}
      />
    );
  }

  // Jika tidak ada jalur yang OPEN, cek apakah ada jalur SCHEDULED untuk ditampilkan informasinya
  const scheduledPeriod = periods.find((p) => p.availability?.state === "SCHEDULED");
  if (periods.some((p) => p.availability?.state === "SCHEDULED")) {
    return <RecruitmentPeriodSelector periods={periods} />;
  }

  return (
    <JoinClient
      period={scheduledPeriod || periods[0] || null}
      departmentOptions={departmentOptions}
      prefillUser={prefillUser}
      hasMultipleOpen={false}
    />
  );
}
