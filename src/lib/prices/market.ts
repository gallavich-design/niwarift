// Loads the market movers for one period and set of filters. Shared by the Market dashboard and its full list.

import { Prisma, type PrismaClient } from "@prisma/client";
import { pipeSplit } from "@/lib/catalog/grouping";
import { convert, type FxTable } from "@/lib/money/money";
import { getFx, getSettings, missingRates } from "./data";
import { cached } from "./cache";
import { compareDay, marketMoves, matchesFilters, PERIODS, type DayPrice, type MarketFilters, type MarketMove, type MoverInfo, type Period } from "./movers";

export const MARKET_SOURCE = "TCGPLAYER";

function pricesOn(db: PrismaClient, day: string): Promise<Map<string, DayPrice>> {
  return cached(`day:${day}`, () => pricesOnUncached(db, day));
}

async function pricesOnUncached(db: PrismaClient, day: string) {
  const rows = await db.priceSnapshot.findMany({ where: { source: MARKET_SOURCE, day }, select: { variantId: true, market: true, mid: true, low: true, currency: true } });
  const m = new Map<string, DayPrice>();
  for (const r of rows) {
    const amount = r.market ?? r.mid ?? r.low;
    if (amount != null) m.set(r.variantId, { amount, currency: r.currency });
  }
  return m;
}

/** Every printing in the catalogue, in the shape the filters need. */
function loadAllInfo(db: PrismaClient): Promise<Map<string, MoverInfo>> {
  return cached("info", () => loadAllInfoUncached(db));
}

async function loadAllInfoUncached(db: PrismaClient): Promise<Map<string, MoverInfo>> {
  const vs = await db.cardVariant.findMany({
    select: {
      id: true,
      collectorNumber: true,
      art: true,
      finish: true,
      rarity: true,
      imageUrl: true,
      set: { select: { code: true } },
      card: { select: { id: true, name: true, type: true, domains: true, imageUrl: true, orientation: true } },
    },
  });
  return new Map(
    vs.map((v) => [
      v.id,
      {
        id: v.id,
        cardId: v.card.id,
        name: v.card.name,
        type: v.card.type,
        domains: pipeSplit(v.card.domains),
        setCode: v.set.code,
        number: v.collectorNumber,
        art: v.art,
        finish: v.finish,
        rarity: v.rarity,
        imageUrl: v.imageUrl ?? v.card.imageUrl,
        landscape: v.card.orientation === "landscape",
      },
    ]),
  );
}

export interface FilterOptions {
  sets: { code: string; name: string }[];
  types: string[];
  domains: string[];
  arts: string[];
  rarities: string[];
}

export type MarketState =
  | { status: "no-prices" | "no-fx"; display: string; period: Period }
  | { status: "no-history"; display: string; period: Period; oldest: string }
  | { status: "ok"; display: string; period: Period; from: string; latest: string; moves: MarketMove[]; info: Map<string, MoverInfo>; up: number; down: number; flat: number; index: MarketIndex };

/** Total market value of every (filtered) printing, one copy each, per price day. */
export interface MarketIndex {
  points: { day: string; value: number }[]; // display currency, at today's exchange rate
  total: number; // latest day
  printings: number; // priced on the latest day
}

/** Same filters as matchesFilters, as SQL over PriceSnapshot ⋈ CardVariant ⋈ Card ⋈ Set. */
function filterSql(f: MarketFilters): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (f.set) parts.push(Prisma.sql`s."code" = ${f.set}`);
  if (f.type) parts.push(Prisma.sql`c."type" = ${f.type}`);
  if (f.domain) parts.push(Prisma.sql`c."domains" LIKE ${`%|${f.domain.replace(/[\\%_]/g, "\\$&")}|%`} ESCAPE '\\'`);
  if (f.art) parts.push(Prisma.sql`v."art" = ${f.art}`);
  if (f.finish) parts.push(Prisma.sql`v."finish" = ${f.finish}`);
  if (f.rarity) parts.push(Prisma.sql`v."rarity" = ${f.rarity}`);
  if (f.q) parts.push(Prisma.sql`LOWER(c."name") LIKE ${`%${f.q.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`} ESCAPE '\\'`);
  return parts.length ? Prisma.sql`AND ${Prisma.join(parts, " AND ")}` : Prisma.empty;
}

export function loadMarketIndex(db: PrismaClient, filters: MarketFilters, fx: FxTable, display: string): Promise<MarketIndex> {
  return cached(`index:${display}:${JSON.stringify(fx)}:${JSON.stringify(filters)}`, () => loadMarketIndexUncached(db, filters, fx, display));
}

async function loadMarketIndexUncached(db: PrismaClient, filters: MarketFilters, fx: FxTable, display: string): Promise<MarketIndex> {
  const rows = await db.$queryRaw<{ day: string; currency: string; total: bigint | number; n: bigint | number }[]>`
    SELECT ps."day" AS day, ps."currency" AS currency, SUM(COALESCE(ps."market", ps."mid", ps."low")) AS total, COUNT(*) AS n
    FROM "PriceSnapshot" ps
    JOIN "CardVariant" v ON v."id" = ps."variantId"
    JOIN "Card" c ON c."id" = v."cardId"
    JOIN "Set" s ON s."id" = v."setId"
    WHERE ps."source" = ${MARKET_SOURCE} AND COALESCE(ps."market", ps."mid", ps."low") IS NOT NULL ${filterSql(filters)}
    GROUP BY ps."day", ps."currency"
    ORDER BY ps."day"`;
  const byDay = new Map<string, { value: number; n: number }>();
  for (const r of rows) {
    if (!fx[r.currency]) continue;
    const e = byDay.get(r.day) ?? { value: 0, n: 0 };
    e.value += convert(Number(r.total), r.currency, display, fx);
    e.n += Number(r.n);
    byDay.set(r.day, e);
  }
  const points = [...byDay.entries()].map(([day, e]) => ({ day, value: e.value }));
  const last = [...byDay.values()].at(-1);
  return { points, total: last?.value ?? 0, printings: last?.n ?? 0 };
}

/** The days that have market prices, newest first (SQL DISTINCT on the source+day index). */
function priceDays(db: PrismaClient): Promise<string[]> {
  return cached("days", async () => {
    const rows = await db.$queryRaw<{ day: string }[]>`SELECT DISTINCT "day" FROM "PriceSnapshot" WHERE "source" = ${MARKET_SOURCE} ORDER BY "day" DESC LIMIT 400`;
    return rows.map((r) => r.day);
  });
}

export async function loadMarket(db: PrismaClient, userId: string | null, period: Period, filters: MarketFilters): Promise<{ state: MarketState; options: FilterOptions }> {
  const settings = await getSettings(db, userId);
  const display = settings.displayCurrency;
  const [fx, dayRows, info, sets] = await Promise.all([
    getFx(db, settings.fxOverrides),
    priceDays(db),
    loadAllInfo(db),
    cached("sets", () => db.set.findMany({ orderBy: [{ releaseDate: "desc" }, { name: "asc" }], select: { code: true, name: true } })),
  ]);
  const all = [...info.values()];
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();
  const options: FilterOptions = {
    sets,
    types: uniq(all.map((v) => v.type)),
    domains: uniq(all.flatMap((v) => v.domains)),
    arts: uniq(all.map((v) => v.art)),
    rarities: uniq(all.map((v) => v.rarity)),
  };

  const days = dayRows;
  const latest = days[0];
  if (!latest) return { state: { status: "no-prices", display, period }, options };
  if (missingRates(fx.table, [display]).length) return { state: { status: "no-fx", display, period }, options };
  const from = compareDay(days, latest, PERIODS[period]);
  if (!from) return { state: { status: "no-history", display, period, oldest: days.at(-1)! }, options };

  const [a, b, index] = await Promise.all([pricesOn(db, from), pricesOn(db, latest), loadMarketIndex(db, filters, fx.table, display)]);
  const moves = marketMoves(a, b, fx.table, display).filter((m) => {
    const v = info.get(m.variantId);
    return !!v && matchesFilters(v, filters);
  });
  const up = moves.filter((m) => m.changeAmount > 0).length;
  const down = moves.filter((m) => m.changeAmount < 0).length;
  return { state: { status: "ok", display, period, from, latest, moves, info, up, down, flat: moves.length - up - down, index }, options };
}
