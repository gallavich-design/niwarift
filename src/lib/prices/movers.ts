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
  const gainers = moves
    .filter((m) => m.changeAmount > 0)
    .sort((a, b) => b.changeAmount - a.changeAmount || b.changePct - a.changePct)
    .slice(0, n);
  const losers = moves
    .filter((m) => m.changeAmount < 0)
    .sort((a, b) => a.changeAmount - b.changeAmount || a.changePct - b.changePct)
    .slice(0, n);
  const up = moves.filter((m) => m.changeAmount > 0).length;
  const down = moves.filter((m) => m.changeAmount < 0).length;
  return { gainers, losers, up, down, flat: moves.length - up - down };
}
