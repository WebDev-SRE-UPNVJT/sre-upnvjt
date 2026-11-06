import React from "react";
import { db } from "@/lib/db";
import { event } from "@/db/schema";
import { desc } from "drizzle-orm";
import EventsClient from "./EventsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Events & RSVP | SRE UPN Veteran Jawa Timur",
  description: "Official events, seminars, workshops, and RSVP registrations by Society of Renewable Energy UPN Veteran Jawa Timur.",
};

export default async function PublicEventsPage() {
  const data = await db.query.event.findMany({
    orderBy: [desc(event.eventDate)],
  });

  return <EventsClient initialEvents={data} />;
}
