import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { eventIcs } from "@/lib/events/events";

// GET /events/:id/ics → the event as a calendar file (opens in Apple/Google Calendar etc.).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  const e = await db.event.findFirst({ where: { id, userId }, include: { venue: true } });
  if (!e) return NextResponse.json({ error: "not found" }, { status: 404 });
  const file = e.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "event";
  return new Response(eventIcs(e, e.venue), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${file}.ics"`, "cache-control": "no-store" },
  });
}
