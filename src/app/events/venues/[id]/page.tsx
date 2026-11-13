import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { PageHeader } from "@/components/ui/PageHeader";
import { VenueForm } from "./VenueForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Venue" };

export default async function VenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  const v = await db.venue.findFirst({ where: { id, userId }, include: { _count: { select: { events: true } } } });
  if (!v) notFound();
  return (
    <div className="mx-auto max-w-[720px] px-4 py-6 md:px-8 md:py-8">
      <Link href="/events" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> Events
      </Link>
      <PageHeader title={v.name} description="Where Riftbound events happen. Used when you add an event." />
      <VenueForm
        events={v._count.events}
        initial={{ id: v.id, name: v.name, city: v.city, area: v.area ?? "", address: v.address ?? "", mapUrl: v.mapUrl ?? "", website: v.website ?? "", notes: v.notes ?? "" }}
      />
    </div>
  );
}
