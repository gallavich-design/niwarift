// Worked examples from the spec (§5), implemented exactly.
import { describe, expect, it } from "vitest";
import { convert, formatMoney, parseMoneyInput } from "./money";

describe("Example E — display currency", () => {
  it("shows Example A's $135.00 as ฿4,455.00 at 33.00", () => {
    const fx = { USD: 1_000_000, THB: 33_000_000 };
    const thb = convert(13500, "USD", "THB", fx);
    expect(thb).toBe(445500);
    expect(formatMoney(thb, "THB")).toBe("฿4,455.00");
  });

  it("converts across non-USD pairs; a round trip drifts by at most half a euro cent", () => {
    const fx = { USD: 1_000_000, THB: 33_745_000, EUR: 893_420 };
    const eur = convert(10000, "THB", "EUR", fx);
    expect(eur).toBe(265); // ฿100.00 ≈ €2.65
    const halfCentInSatang = Math.ceil(fx.THB / fx.EUR / 2);
    expect(Math.abs(convert(eur, "EUR", "THB", fx) - 10000)).toBeLessThanOrEqual(halfCentInSatang);
  });

  it("formats signs and negatives", () => {
    expect(formatMoney(-1234, "USD")).toBe("−$12.34");
    expect(formatMoney(1600, "USD", { sign: true })).toBe("+$16.00");
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["60", 6000],
    ["15.5", 1550],
    ["1,234.56", 123456],
    ["฿99", 9900],
    ["0.07", 7],
  ])("%s → %d", (s, v) => expect(parseMoneyInput(s)).toBe(v));
  it.each(["", "abc", "1.234", "."])("rejects %s", (s) => expect(parseMoneyInput(s)).toBeNull());
});
