// Settings, exchange rates and price lookups for one user.

import type { PrismaClient } from "@prisma/client";
import { dayKey } from "@/config/app";
import type { FxTable } from "@/lib/money/money";
import { manualSource } from "@/lib/domain/enums";

export interface PriceQuote {
  amount: number; // minor units, source currency
  currency: string;
  source: string; // TCGPLAYER | LOCAL | CARDMARKET | MANUAL
  asOf: Date; // when this price was captured / seen
  day: string;
  detail?: string; // e.g. "Facebook group" for local reports
}

export type PriceSeries = Map<string, { day: string; amount: number; currency: string }[]>; // sorted by day asc

/** Latest price on or before `day` (series sorted ascending). */
export function priceOn(series: { day: string; amount: number; currency: string }[] | undefined, day: string) {
  if (!series?.length) return null;
  let lo = 0;
  let hi = series.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].day <= day) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? null : series[found];
}

export interface UserSettings {
  displayCurrency: string;
  defaultValuationSource: string;
  fxOverrides: Record<string, number>; // quote → rateE6 per USD
  conditionMultipliers: Record<string, number>;
}

function parseJson<T>(s: string, fallback: T): T {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/** Matches no user: lets user-owned queries run (and find nothing) for visitors who aren't logged in. */
export const NOBODY = "~nobody";

const DEFAULT_MULTIPLIERS = { NM: 100, LP: 85, MP: 70, HP: 50, DMG: 30 };

/** Exchange-rate overrides are set by the admin and apply to everyone. */
async function adminFxOverrides(db: PrismaClient): Promise<Record<string, number>> {
  const s = await db.settings.findFirst({ where: { user: { isAdmin: true } }, select: { fxOverrides: true } });
  return s ? parseJson(s.fxOverrides, {}) : {};
}

/** A user's display settings; a visitor (null) gets the defaults. Page loads never write. */
export async function getSettings(db: PrismaClient, userId: string | null): Promise<UserSettings> {
  const [s, fxOverrides] = await Promise.all([userId ? db.settings.findUnique({ where: { userId } }) : null, adminFxOverrides(db)]);
  return {
    displayCurrency: s?.displayCurrency ?? "THB",
    defaultValuationSource: s?.defaultValuationSource ?? "TCGPLAYER",
    fxOverrides,
    conditionMultipliers: s ? parseJson(s.conditionMultipliers, DEFAULT_MULTIPLIERS) : DEFAULT_MULTIPLIERS,
  };
}

export interface FxInfo {
  table: FxTable;
  rates: { quote: string; rateE6: number; day: string | null; source: string; overridden: boolean }[];
  missing: string[];
}

export async function getFx(db: PrismaClient, overrides: Record<string, number>, quotes = ["THB", "EUR"]): Promise<FxInfo> {
  const table: FxTable = { USD: 1_000_000 };
  const rates: FxInfo["rates"] = [];
  const missing: string[] = [];
  for (const q of quotes) {
    if (overrides[q]) {
      table[q] = overrides[q];
      rates.push({ quote: q, rateE6: overrides[q], day: null, source: "Manual override (Settings)", overridden: true });
      continue;
    }
    const r = await db.fxRate.findFirst({ where: { base: "USD", quote: q }, orderBy: { day: "desc" } });
    if (r) {
      table[q] = r.rateE6;
      rates.push({ quote: q, rateE6: r.rateE6, day: r.day, source: r.source, overridden: false });
    } else missing.push(q);
  }
  return { table, rates, missing };
}

/** Current price per variant for a source. A manual override always wins. */
export async function getPriceBook(
  db: PrismaClient,
  userId: string | null,
  variantIds: string[],
  source: string,
  asOfDay: string = dayKey(),
): Promise<Map<string, PriceQuote>> {
  const book = new Map<string, PriceQuote>();
  if (!variantIds.length) return book;

  if (source === "LOCAL") {
    const reports = await db.localPriceReport.findMany({
      where: { userId: userId ?? NOBODY, variantId: { in: variantIds } },
      orderBy: [{ seenOn: "desc" }, { createdAt: "desc" }],
    });
    for (const r of reports) {
      const day = dayKey(r.seenOn);
      if (day > asOfDay || book.has(r.variantId)) continue;
      book.set(r.variantId, { amount: r.price, currency: r.currency, source: "LOCAL", asOf: r.seenOn, day, detail: r.whereSeen });
    }
  } else {
    const snaps = await db.priceSnapshot.findMany({
      where: { variantId: { in: variantIds }, source, day: { lte: asOfDay } },
      orderBy: { day: "desc" },
    });
    for (const s of snaps) {
      if (book.has(s.variantId)) continue;
      const amount = s.market ?? s.mid ?? s.low;
      if (amount == null) continue;
      book.set(s.variantId, {
        amount,
        currency: s.currency,
        source,
        asOf: s.capturedAt,
        day: s.day,
        detail: s.market == null ? (s.mid != null ? "mid (no market price)" : "low (no market price)") : undefined,
      });
    }
  }

  const manual = await db.manualPrice.findMany({ where: { userId: userId ?? NOBODY, variantId: { in: variantIds } } });
  for (const m of manual) {
    book.set(m.variantId, { amount: m.price, currency: m.currency, source: "MANUAL", asOf: m.updatedAt, day: dayKey(m.updatedAt), detail: m.note ?? undefined });
  }
  return book;
}

/** Day-by-day price history per variant for one source (manual overrides replace the series). */
export async function getPriceSeries(
  db: PrismaClient,
  userId: string | null,
  variantIds: string[],
  source: string,
  fromDay?: string,
): Promise<PriceSeries> {
  const series: PriceSeries = new Map();
  if (!variantIds.length) return series;
  const push = (id: string, day: string, amount: number, currency: string) => {
    const list = series.get(id) ?? [];
    const last = list[list.length - 1];
    if (last?.day === day) last.amount = amount;
    else list.push({ day, amount, currency });
    series.set(id, list);
  };

  const manualIds = new Set(
    (await db.manualPrice.findMany({ where: { userId: userId ?? NOBODY, variantId: { in: variantIds } }, select: { variantId: true } })).map((m) => m.variantId),
  );
  const others = variantIds.filter((id) => !manualIds.has(id));

  if (source === "LOCAL") {
    const reports = await db.localPriceReport.findMany({
      where: { userId: userId ?? NOBODY, variantId: { in: others } },
      orderBy: [{ seenOn: "asc" }, { createdAt: "asc" }],
    });
    for (const r of reports) {
      const day = dayKey(r.seenOn);
      if (!fromDay || day >= fromDay) push(r.variantId, day, r.price, r.currency);
    }
  } else if (others.length) {
    const snaps = await db.priceSnapshot.findMany({
      where: { variantId: { in: others }, source, ...(fromDay ? { day: { gte: fromDay } } : {}) },
      orderBy: { day: "asc" },
    });
    for (const s of snaps) {
      const amount = s.market ?? s.mid ?? s.low;
      if (amount != null) push(s.variantId, s.day, amount, s.currency);
    }
  }
  if (manualIds.size) {
    const snaps = await db.priceSnapshot.findMany({
      where: { variantId: { in: [...manualIds] }, source: manualSource(userId ?? NOBODY), ...(fromDay ? { day: { gte: fromDay } } : {}) },
      orderBy: { day: "asc" },
    });
    for (const s of snaps) if (s.market != null) push(s.variantId, s.day, s.market, s.currency);
  }
  return series;
}

export async function availableSources(db: PrismaClient, userId: string | null): Promise<string[]> {
  const [cm, local] = await Promise.all([
    db.priceSnapshot.findFirst({ where: { source: "CARDMARKET" }, select: { id: true } }),
    db.localPriceReport.findFirst({ where: { userId: userId ?? NOBODY }, select: { id: true } }),
  ]);
  return ["TCGPLAYER", ...(local ? ["LOCAL"] : []), ...(cm ? ["CARDMARKET"] : [])];
}

/** Currencies a page needs that have no FX rate (USD is the base and always known). */
export function missingRates(table: FxTable, currencies: Iterable<string>): string[] {
  return [...new Set(currencies)].filter((c) => !table[c]);
}

/** Price days present in a series map, ascending. */
export function seriesDays(series: PriceSeries): string[] {
  const days = new Set<string>();
  for (const list of series.values()) for (const p of list) days.add(p.day);
  return [...days].sort();
}
