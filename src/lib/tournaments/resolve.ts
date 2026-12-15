// Matches a TopDeck.gg decklist against the card catalogue. TopDeck gives each entry a collector code
// ("OGN-001", "OGS-019a"); that is tried first, then the card's name, the same way pasted decklists are
// matched. Anything left over is returned so the deck page can ask about it.

import type { PrismaClient } from "@prisma/client";
import { getSearchIndex } from "@/lib/catalog/search";
import { matchName, sectionFor, type UnrecognizedLine } from "@/lib/decks/resolve";
import type { DeckLine } from "@/lib/decks/types";
import type { DeckEntry, Standing, Zone } from "./topdeck";

export const ZONE_ORDER: Zone[] = ["LEGEND", "CHAMPION", "MAIN", "BATTLEFIELDS", "RUNES", "SIDEBOARD"];

export interface CodeHit {
  cardId: string;
  type: string;
}

export interface ResolvedDeck {
  lines: DeckLine[];
  unrecognized: UnrecognizedLine[];
}

/** "OGN-001", "ogn-1a", "SFD-R02" → { set: "OGN", number: 1 }; null when it isn't a collector code. */
export function splitCode(code: string | null): { set: string; number: number } | null {
  const m = code?.trim().match(/^([A-Z]{2,4})-0*(\d{1,4})[A-Z*]?$/i);
  return m ? { set: m[1].toUpperCase(), number: Number(m[2]) } : null;
}

/** Pure matching step: code lookup first, name lookup second. */
export function resolveEntries(
  deck: NonNullable<Standing["deck"]>,
  byCode: (code: string | null) => CodeHit | null,
  byName: (name: string) => ({ cardId: string; type: string } | { suggestions: { cardId: string; name: string }[] }),
): ResolvedDeck {
  const merged = new Map<string, DeckLine>();
  const unrecognized: UnrecognizedLine[] = [];
  let lineNo = 0;
  for (const zone of ZONE_ORDER) {
    for (const e of deck[zone] ?? ([] as DeckEntry[])) {
      lineNo++;
      const hit = byCode(e.code) ?? byName(e.name);
      if ("suggestions" in hit) {
        unrecognized.push({ lineNo, raw: `${e.count} ${e.name}${e.code ? ` (${e.code})` : ""}`, name: e.name, quantity: e.count, sectionHint: zone, suggestions: hit.suggestions });
        continue;
      }
      const section = sectionFor({ type: hit.type }, zone);
      const k = `${section}|${hit.cardId}`;
      const cur = merged.get(k);
      if (cur) cur.quantity += e.count;
      else merged.set(k, { cardId: hit.cardId, section, quantity: e.count, proxyQuantity: 0 });
    }
  }
  return { lines: [...merged.values()], unrecognized };
}

export async function resolveTopdeckDeck(db: PrismaClient, deck: NonNullable<Standing["deck"]>): Promise<ResolvedDeck> {
  const entries = Object.values(deck).flat();
  const wanted = entries.map((e) => splitCode(e.code)).filter((c): c is NonNullable<typeof c> => !!c);
  const rows = wanted.length
    ? await db.cardVariant.findMany({
        where: { OR: wanted.map((c) => ({ collectorNumber: c.number, set: { code: c.set } })) },
        select: { cardId: true, collectorNumber: true, set: { select: { code: true } }, card: { select: { type: true } } },
      })
    : [];
  // A number shared by two different cards is ambiguous; the name decides those.
  const codeMap = new Map<string, CodeHit[]>();
  for (const r of rows) {
    const k = `${r.set.code}-${r.collectorNumber}`;
    const list = codeMap.get(k) ?? [];
    list.push({ cardId: r.cardId, type: r.card.type });
    codeMap.set(k, list);
  }
  const idx = await getSearchIndex(db);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return resolveEntries(
    deck,
    (code) => {
      const c = splitCode(code);
      const list = c ? codeMap.get(`${c.set}-${c.number}`) : undefined;
      if (!list?.length) return null;
      const ids = new Set(list.map((l) => l.cardId));
      if (ids.size === 1) return list[0];
      return null; // ambiguous number: let the name decide
    },
    (name) => {
      const m = matchName(idx, name);
      if ("suggestions" in m) {
        // "Jinx, Loose Cannon" vs "Jinx - Loose Cannon": compare letters and digits only.
        const loose = idx.docs.find((d) => norm(d.doc.name) === norm(name));
        if (loose) return { cardId: loose.doc.id, type: loose.doc.type };
        return { suggestions: m.suggestions.map((d) => ({ cardId: d.id, name: d.name })) };
      }
      return { cardId: m.doc.id, type: m.doc.type };
    },
  );
}
