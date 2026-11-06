import React from "react";
import { db } from "@/lib/db";
import { event } from "@/db/schema";
import { eq, or } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import EventRsvpClient from "./EventRsvpClient";

export const dynamic = "force-dynamic";

export default async function EventRsvpPage({ params }) {
  const resolvedParams = await params;
  const paramVal = resolvedParams.id;
  if (!paramVal) notFound();

  const isNumeric = /^\d+$/.test(paramVal);
  const ev = await db.query.event.findFirst({
    where: isNumeric
      ? or(eq(event.id, parseInt(paramVal)), eq(event.slug, paramVal))
      : eq(event.slug, paramVal),
  });

  if (!ev) notFound();

  // If event has slug, redirect to canonical /rsvp/slug
  if (ev.slug) {
    redirect(`/rsvp/${ev.slug}`);
  }

  return <EventRsvpClient eventData={ev} />;
}
