import React from "react";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPublicRecruitmentData } from "@/lib/recruitmentData";
import JoinClient from "../JoinClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { periods } = await getPublicRecruitmentData();
  const period = periods.find((p) => p.slug === slug);
  if (!period) {
    return { title: "Pendaftaran Tidak Ditemukan | SRE UPNVJT" };
  }
  return {
    title: `${period.title} (${period.targetLabel}) | SRE UPNVJT`,
    description: period.description || `Formulir pendaftaran ${period.targetLabel} SRE UPNVJT.`,
  };
}

export default async function JoinBySlugPage({ params }) {
  const { slug } = await params;
  const [{ periods, departmentOptions }, session] = await Promise.all([
    getPublicRecruitmentData(),
    getServerSession(authOptions),
  ]);

  const period = periods.find((p) => p.slug === slug);
  if (!period) {
    notFound();
  }

  const openPeriods = periods.filter((p) => p.availability?.state === "OPEN");
  const prefillUser = session?.user
    ? { name: session.user.name || "", email: session.user.email || "", npm: session.user.npm || "" }
    : null;

  return (
    <JoinClient
      period={period}
      departmentOptions={departmentOptions}
      prefillUser={prefillUser}
      hasMultipleOpen={openPeriods.length > 1}
    />
  );
}
