// What the event form needs: your venues, decks, and the kinds/formats you've used before.
import { db } from "@/lib/db";

export async function loadEventFormData(userId: string) {
  const [venues, decks, used] = await Promise.all([
    db.venue.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true, area: true, city: true } }),
    db.deck.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, select: { id: true, name: true } }),
    db.event.findMany({ where: { userId }, select: { kind: true, gameFormat: true }, orderBy: { startsAt: "desc" }, take: 200 }),
  ]);
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  return { venues, decks, kinds: uniq(used.map((u) => u.kind)), formats: uniq(used.map((u) => u.gameFormat)) };
}
