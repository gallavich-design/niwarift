// Market movers: every printing's price on one day vs an earlier day, ranked by how much its value
// changed (in the display currency). Pure — the dashboard loads the two days of prices and passes them in.

import { addDays } from "@/config/app";
import { convert, type FxTable } from "@/lib/money/money";

export interface DayPrice {
  amount: number; // minor units, source currency
  currency: string;
}

export interface MarketMove {
  variantId: string;
  from: number; // display currency, minor units
  to: number;
  changeAmount: number; // to − from
  changePct: number; // relative to from
}

export const PERIODS = { "1d": 1, "7d": 7, "30d": 30 } as const;
export type Period = keyof typeof PERIODS;

/**
 * The day to compare against: the latest price day at least `days` before `latest`.
 * Price days can have gaps (a missed job), so "7 days ago" means the closest day on or before it.
 */
export function compareDay(priceDays: string[], latest: string, days: number): string | null {
  const target = addDays(latest, -days);
  let best: string | null = null;
  for (const d of priceDays) if (d <= target && (best == null || d > best)) best = d;
  return best;
}

/** Printings priced on both days, with their change. Prices that can't be converted are skipped. */
export function marketMoves(from: Map<string, DayPrice>, to: Map<string, DayPrice>, fx: FxTable, display: string): MarketMove[] {
  const out: MarketMove[] = [];
  for (const [variantId, b] of to) {
    const a = from.get(variantId);
    if (!a || a.amount <= 0 || !fx[a.currency] || !fx[b.currency] || !fx[display]) continue;
    const f = convert(a.amount, a.currency, display, fx);
    const t = convert(b.amount, b.currency, display, fx);
    if (f <= 0) continue;
    out.push({ variantId, from: f, to: t, changeAmount: t - f, changePct: ((t - f) / f) * 100 });
  }
  return out;
}

/** Top `n` risers and fallers by value changed; ties go to the bigger % move. */
export function topMovers(moves: MarketMove[], n = 10) {
  const up = moves.filter((m) => m.changeAmount > 0).length;
  const down = moves.filter((m) => m.changeAmount < 0).length;
  return { gainers: rankMoves(moves, "up").slice(0, n), losers: rankMoves(moves, "down").slice(0, n), up, down, flat: moves.length - up - down };
}

// ───────────────────────────── filters & full list ─────────────────────────────

/** What a printing looks like, for filtering movers. */
export interface MoverInfo {
  id: string;
  cardId: string;
  name: string;
  type: string; // Unit | Spell | Gear | Legend | Battlefield | Rune …
  domains: string[];
  setCode: string;
  number: number | null;
  art: string; // STANDARD | ALTERNATE | OVERNUMBERED | SIGNATURE | PROMO | METAL
  finish: string; // NORMAL | FOIL
  rarity: string | null;
  imageUrl: string | null;
  landscape: boolean;
}

export const FILTER_KEYS = ["set", "type", "domain", "art", "finish", "rarity", "q"] as const;
export type MarketFilters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;

/** Picks the filter values out of a page's search params (blank values dropped). */
export function parseFilters(sp: Record<string, string | string[] | undefined>): MarketFilters {
  const f: MarketFilters = {};
  for (const k of FILTER_KEYS) {
    const v = sp[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    if (s) f[k] = s;
  }
  return f;
}

export function matchesFilters(v: MoverInfo, f: MarketFilters): boolean {
  if (f.set && v.setCode !== f.set) return false;
  if (f.type && v.type !== f.type) return false;
  if (f.domain && !v.domains.includes(f.domain)) return false;
  if (f.art && v.art !== f.art) return false;
  if (f.finish && v.finish !== f.finish) return false;
  if (f.rarity && v.rarity !== f.rarity) return false;
  if (f.q && !v.name.toLowerCase().includes(f.q.toLowerCase())) return false;
  return true;
}

export type Direction = "up" | "down";
export type SortBy = "amount" | "pct";

/** Every riser (or faller), biggest first — by value changed, or by % changed. */
export function rankMoves(moves: MarketMove[], dir: Direction, sort: SortBy = "amount"): MarketMove[] {
  const s = dir === "up" ? 1 : -1;
  const key = (m: MarketMove) => (sort === "pct" ? m.changePct : m.changeAmount);
  const tie = (m: MarketMove) => (sort === "pct" ? m.changeAmount : m.changePct);
  return moves.filter((m) => s * m.changeAmount > 0).sort((a, b) => s * (key(b) - key(a)) || s * (tie(b) - tie(a)));
}
