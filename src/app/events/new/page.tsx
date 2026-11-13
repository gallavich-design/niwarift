import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getCurrentUserId } from "@/lib/currentUser";
import { dayKey } from "@/config/app";
import { PageHeader } from "@/components/ui/PageHeader";
import { EventForm } from "../EventForm";
import { loadEventFormData } from "../formData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add event" };

export default async function NewEventPage() {
  const userId = await getCurrentUserId();
  const data = await loadEventFormData(userId);
  const today = dayKey();
  return (
    <div className="mx-auto max-w-[720px] px-4 py-6 md:px-8 md:py-8">
      <Link href="/events" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> Events
      </Link>
      <PageHeader title="Add event" description="An event you want to keep track of. Paste its official link so it's one tap away." />
      <EventForm
        {...data}
        today={today}
        initial={{ title: "", kind: "", gameFormat: "", day: today, time: "18:00", endTime: "", venueId: data.venues[0]?.id ?? "", entryFee: "", url: "", status: "INTERESTED", deckId: "", placing: "", players: "", wins: "", losses: "", draws: "", notes: "" }}
      />
    </div>
  );
}
