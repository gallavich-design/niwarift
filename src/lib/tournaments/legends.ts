import type { PrismaClient } from "@prisma/client";
import { getSearchIndex } from "@/lib/catalog/search";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Legend name as TopDeck writes it → the catalogue card (for its picture and link). */
export async function legendLookup(db: PrismaClient): Promise<(name: string | null) => { id: string; imageUrl: string | null } | null> {
  const idx = await getSearchIndex(db);
  const legends = new Map<string, { id: string; imageUrl: string | null }>();
  for (const { doc } of idx.docs) if (doc.type === "Legend") legends.set(norm(doc.name), { id: doc.id, imageUrl: doc.imageUrl });
  return (name) => {
    if (!name) return null;
    const k = norm(name);
    if (legends.has(k)) return legends.get(k)!;
    // "Jinx" alone, or the name with its title: match on the champion part when only one fits.
    const hits = [...legends.entries()].filter(([n]) => n.startsWith(k) || k.startsWith(n));
    return hits.length === 1 ? hits[0][1] : null;
  };
}
