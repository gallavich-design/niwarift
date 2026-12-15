import type { PrismaClient } from "@prisma/client";
import { getSearchIndex } from "@/lib/catalog/search";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Legend name as tournament data writes it → the catalogue card (for its picture and link). */
export async function legendLookup(db: PrismaClient): Promise<(name: string | null) => { id: string; imageUrl: string | null } | null> {
  const idx = await getSearchIndex(db);
  const legends = new Map<string, { id: string; imageUrl: string | null }>();
  for (const { doc } of idx.docs) if (doc.type === "Legend") legends.set(norm(doc.name), { id: doc.id, imageUrl: doc.imageUrl });
  // Pictures live on printings; many cards have none of their own. Take the base printing's.
  const missing = [...legends.values()].filter((l) => !l.imageUrl).map((l) => l.id);
  if (missing.length) {
    const vs = await db.cardVariant.findMany({
      where: { cardId: { in: missing }, imageUrl: { not: null } },
      select: { cardId: true, imageUrl: true, art: true, finish: true },
      orderBy: [{ collectorNumber: "asc" }],
    });
    const best = new Map<string, string>();
    const rank = (v: { art: string; finish: string }) => (v.art === "STANDARD" ? 0 : 2) + (v.finish === "NORMAL" ? 0 : 1);
    for (const v of [...vs].sort((a, b) => rank(a) - rank(b))) if (!best.has(v.cardId)) best.set(v.cardId, v.imageUrl!);
    for (const l of legends.values()) l.imageUrl ??= best.get(l.id) ?? null;
  }
  return (name) => {
    if (!name) return null;
    const k = norm(name);
    if (legends.has(k)) return legends.get(k)!;
    // "Jinx" alone, or the name with its title: match on the champion part when only one fits.
    const hits = [...legends.entries()].filter(([n]) => n.startsWith(k) || k.startsWith(n));
    return hits.length === 1 ? hits[0][1] : null;
  };
}
