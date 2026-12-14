import { describe, expect, it } from "vitest";
import { compareDay, marketMoves, topMovers, type DayPrice } from "./movers";

const fx = { USD: 1_000_000, THB: 33_000_000 };
const usd = (amount: number): DayPrice => ({ amount, currency: "USD" });

describe("compareDay", () => {
  const days = ["2026-12-01", "2026-12-06", "2026-12-07", "2026-12-13", "2026-12-14"];
  it("takes the latest price day on or before the target", () => {
    expect(compareDay(days, "2026-12-14", 1)).toBe("2026-12-13");
    expect(compareDay(days, "2026-12-14", 7)).toBe("2026-12-07");
    expect(compareDay(days, "2026-12-13", 7)).toBe("2026-12-06"); // 12-06 is exactly 7 days back
    expect(compareDay(days, "2026-12-14", 10)).toBe("2026-12-01"); // gap: closest earlier day
  });
  it("is null when there isn't enough history", () => {
    expect(compareDay(days, "2026-12-14", 30)).toBeNull();
    expect(compareDay(["2026-12-14"], "2026-12-14", 1)).toBeNull();
  });
});

describe("market movers", () => {
  const from = new Map([
    ["cheap-spike", usd(100)], // $1 → $3: +200% but only +$2
    ["chase", usd(10_000)], // $100 → $130: +30%, +$30
    ["mid", usd(2_000)], // $20 → $25
    ["crash", usd(5_000)], // $50 → $20
    ["dip", usd(300)], // $3 → $2
    ["flat", usd(700)],
    ["gone", usd(900)], // no price today
  ]);
  const to = new Map([
    ["cheap-spike", usd(300)],
    ["chase", usd(13_000)],
    ["mid", usd(2_500)],
    ["crash", usd(2_000)],
    ["dip", usd(200)],
    ["flat", usd(700)],
    ["new", usd(5_000)], // no earlier price
  ]);

  it("ranks by value changed, not percent", () => {
    const r = topMovers(marketMoves(from, to, fx, "USD"));
    expect(r.gainers.map((m) => m.variantId)).toEqual(["chase", "mid", "cheap-spike"]);
    expect(r.losers.map((m) => m.variantId)).toEqual(["crash", "dip"]);
    expect(r.gainers[0]).toMatchObject({ from: 10_000, to: 13_000, changeAmount: 3_000, changePct: 30 });
    expect(r.losers[0]).toMatchObject({ changeAmount: -3_000, changePct: -60 });
  });

  it("only compares printings priced on both days, and counts up / down / flat", () => {
    const r = topMovers(marketMoves(from, to, fx, "USD"));
    expect([r.up, r.down, r.flat]).toEqual([3, 2, 1]);
  });

  it("keeps the top n of each side", () => {
    const r = topMovers(marketMoves(from, to, fx, "USD"), 1);
    expect(r.gainers).toHaveLength(1);
    expect(r.losers).toHaveLength(1);
  });

  it("converts to the display currency", () => {
    const [m] = marketMoves(new Map([["a", usd(100)]]), new Map([["a", usd(200)]]), fx, "THB");
    expect(m).toMatchObject({ from: 3_300, to: 6_600, changeAmount: 3_300 });
  });

  it("skips prices with no exchange rate", () => {
    expect(marketMoves(new Map([["a", usd(100)]]), new Map([["a", usd(200)]]), fx, "EUR")).toEqual([]);
  });
});
