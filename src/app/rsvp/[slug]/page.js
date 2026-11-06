import React from "react";
import { db } from "@/lib/db";
import { event } from "@/db/schema";
import { eq, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import EventRsvpClient from "@/app/events/[id]/EventRsvpClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug;
  if (!slug) return { title: "Event Tidak Ditemukan" };

  const isNumeric = /^\d+$/.test(slug);
  const ev = await db.query.event.findFirst({
    where: isNumeric
      ? or(eq(event.slug, slug), eq(event.id, parseInt(slug)))
      : eq(event.slug, slug),
  });

  if (!ev) return { title: "Event Tidak Ditemukan" };

  return {
    title: `RSVP: ${ev.title} | SRE UPNVJT`,
    description: ev.description?.slice(0, 160) || "Konfirmasi kehadiran dan pendaftaran kegiatan SRE UPNVJT.",
  };
}

export default async function RsvpBySlugPage({ params }) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug;
  if (!slug) notFound();

  const isNumeric = /^\d+$/.test(slug);
  const ev = await db.query.event.findFirst({
    where: isNumeric
      ? or(eq(event.slug, slug), eq(event.id, parseInt(slug)))
      : eq(event.slug, slug),
  });

  if (!ev) notFound();

  return <EventRsvpClient eventData={ev} />;
}

