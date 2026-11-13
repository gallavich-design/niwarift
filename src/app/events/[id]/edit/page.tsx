import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { dayKey } from "@/config/app";
import { bangkokParts, type EventStatus } from "@/lib/events/events";
import { PageHeader } from "@/components/ui/PageHeader";
import { EventForm } from "../../EventForm";
import { loadEventFormData } from "../../formData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit event" };

const str = (n: number | null) => (n == null ? "" : String(n));

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  const e = await db.event.findFirst({ where: { id, userId } });
  if (!e) notFound();
  const data = await loadEventFormData(userId);
  const start = bangkokParts(e.startsAt);
  return (
    <div className="mx-auto max-w-[720px] px-4 py-6 md:px-8 md:py-8">
      <Link href="/events" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> Events
      </Link>
      <PageHeader title="Edit event" />
      <EventForm
        {...data}
        today={dayKey()}
        initial={{
          id: e.id,
          title: e.title,
          kind: e.kind ?? "",
          gameFormat: e.gameFormat ?? "",
          day: start.day,
          time: start.time,
          endTime: e.endsAt ? bangkokParts(e.endsAt).time : "",
          venueId: e.venueId ?? "",
          entryFee: e.entryFee != null ? (e.entryFee / 100).toFixed(e.entryFee % 100 ? 2 : 0) : "",
          url: e.url ?? "",
          status: e.status as EventStatus,
          deckId: e.deckId ?? "",
          placing: str(e.placing),
          players: str(e.players),
          wins: str(e.wins),
          losses: str(e.losses),
          draws: str(e.draws),
          notes: e.notes ?? "",
        }}
      />
    </div>
  );
}
