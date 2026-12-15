// Automatic errata: the daily card sync compares each card's rules text with what it had before and
// records a change as an ERRATA ruling with the old and new text. No manual entry needed.

import type { PrismaClient } from "@prisma/client";
import { dayKey, dayToDate } from "@/config/app";

/**
 * More changed cards than this in one sync looks like the card database reformatting its text
 * (icons, punctuation) rather than errata, so none are recorded for that run.
 */
export const MAX_AUTO_ERRATA = 40;

export const AUTO_ERRATA_SUMMARY = "Found automatically: this card's rules text changed in the card database.";

export interface TextChange {
  cardId: string;
  name: string;
  oldText: string;
  newText: string;
}

/** Rules text compared ignoring spacing and line breaks, which the card database sometimes reflows. */
export const normRules = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();

/** Cards whose rules text really changed. A card that had no text before, or has none now, isn't errata. */
export function detectTextChanges(before: Map<string, string | null>, after: { cardId: string; name: string; rulesText: string | null }[]): TextChange[] {
  const out: TextChange[] = [];
  for (const c of after) {
    if (!before.has(c.cardId)) continue; // new card
    const oldText = normRules(before.get(c.cardId));
    const newText = normRules(c.rulesText);
    if (oldText && newText && oldText !== newText) out.push({ cardId: c.cardId, name: c.name, oldText: before.get(c.cardId)!.trim(), newText: c.rulesText!.trim() });
  }
  return out;
}

/** Saves detected changes as errata dated `now`. Returns how many were recorded. */
export async function recordAutoErrata(db: PrismaClient, changes: TextChange[], now = new Date()): Promise<{ recorded: number; skipped: boolean }> {
  if (changes.length === 0) return { recorded: 0, skipped: false };
  if (changes.length > MAX_AUTO_ERRATA) return { recorded: 0, skipped: true };
  const day = dayToDate(dayKey(now));
  let recorded = 0;
  for (const c of changes) {
    // Don't record the same change twice (e.g. a sync re-run after a partial failure).
    const dup = await db.rulingEvent.findFirst({ where: { type: "ERRATA", newText: c.newText, cards: { some: { cardId: c.cardId } } }, select: { id: true } });
    if (dup) continue;
    // Riot's own errata for this card (read from their news) already covers the change.
    const official = await db.rulingEvent.findFirst({
      where: { type: "ERRATA", sourceUrl: { not: null }, cards: { some: { cardId: c.cardId } }, effectiveOn: { gte: new Date(now.getTime() - 120 * 86_400_000) } },
      select: { id: true },
    });
    if (official) continue;
    await db.rulingEvent.create({
      data: { type: "ERRATA", title: c.name, effectiveOn: day, summary: AUTO_ERRATA_SUMMARY, oldText: c.oldText, newText: c.newText, cards: { create: [{ cardId: c.cardId }] } },
    });
    recorded++;
  }
  return { recorded, skipped: false };
}
