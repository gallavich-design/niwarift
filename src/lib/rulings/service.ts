// Errata, bans, unbans and rotations (spec §4.7). Rotation rulings set the set's Standard rotation date.

import type { PrismaClient } from "@prisma/client";
import { dayKey, dayToDate } from "@/config/app";
import { ROTATION_DATES } from "@/config/rotation";

export const RULING_TYPES = ["ERRATA", "BAN", "UNBAN", "ROTATION"] as const;
export type RulingType = (typeof RULING_TYPES)[number];

export const RULING_LABEL: Record<RulingType, string> = { ERRATA: "Errata", BAN: "Ban", UNBAN: "Unban", ROTATION: "Rotation" };

export interface RulingInput {
  type: RulingType;
  title: string;
  effectiveOn: string; // YYYY-MM-DD
  summary?: string | null;
  oldText?: string | null;
  newText?: string | null;
  sourceUrl?: string | null;
  cardIds: string[];
  setCode?: string | null;
}

/** A set's rotation date: its latest rotation ruling, else config/rotation.ts. */
export async function effectiveRotation(db: PrismaClient, setCode: string): Promise<Date | null> {
  const r = await db.rulingEvent.findFirst({ where: { type: "ROTATION", setCode }, orderBy: [{ createdAt: "desc" }] });
  if (r) return r.effectiveOn;
  const cfg = ROTATION_DATES[setCode];
  return cfg ? new Date(`${cfg}T00:00:00Z`) : null;
}

async function applyRotation(db: PrismaClient, setCode: string) {
  const rotatesOn = await effectiveRotation(db, setCode);
  await db.set.updateMany({ where: { code: setCode }, data: { rotatesOn } });
}

/** Cards a ruling touches: the listed cards, plus every card of the set for a rotation. */
export async function affectedCardIds(db: PrismaClient, ruling: { id: string; type: string; setCode: string | null }): Promise<string[]> {
  const listed = (await db.rulingEventCard.findMany({ where: { rulingId: ruling.id }, select: { cardId: true } })).map((c) => c.cardId);
  if (ruling.type !== "ROTATION" || !ruling.setCode) return listed;
  const inSet = await db.card.findMany({ where: { set: { code: ruling.setCode } }, select: { id: true } });
  return [...new Set([...listed, ...inSet.map((c) => c.id)])];
}

export async function createRuling(db: PrismaClient, input: RulingInput) {
  const ruling = await db.rulingEvent.create({
    data: {
      type: input.type,
      title: input.title,
      effectiveOn: dayToDate(input.effectiveOn),
      summary: input.summary || null,
      oldText: input.oldText || null,
      newText: input.newText || null,
      sourceUrl: input.sourceUrl || null,
      setCode: input.type === "ROTATION" ? input.setCode || null : null,
      cards: { create: [...new Set(input.cardIds)].map((cardId) => ({ cardId })) },
    },
  });
  if (ruling.setCode) await applyRotation(db, ruling.setCode);
  return ruling;
}

export async function deleteRuling(db: PrismaClient, id: string) {
  const r = await db.rulingEvent.delete({ where: { id } });
  if (r.setCode) await applyRotation(db, r.setCode);
  return r;
}

/** Recent errata (and current bans) touching a deck's cards — for deck badges. */
export async function deckRulingBadges(db: PrismaClient, cardIds: string[], sinceDays = 90) {
  if (!cardIds.length) return { errata: [] as { date: string; count: number }[] };
  const since = new Date(Date.now() - sinceDays * 86_400_000);
  const rows = await db.rulingEventCard.findMany({
    where: { cardId: { in: cardIds }, ruling: { type: "ERRATA", effectiveOn: { gte: since } } },
    include: { ruling: { select: { effectiveOn: true } } },
  });
  const byDate = new Map<string, Set<string>>();
  for (const r of rows) {
    const d = dayKey(r.ruling.effectiveOn);
    byDate.set(d, (byDate.get(d) ?? new Set()).add(r.cardId));
  }
  return { errata: [...byDate.entries()].map(([date, s]) => ({ date, count: s.size })).sort((a, b) => b.date.localeCompare(a.date)) };
}
