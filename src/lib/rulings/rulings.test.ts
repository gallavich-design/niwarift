import { describe, expect, it } from "vitest";
import { wordDiff } from "./textDiff";
import { monthsUntil, nextRotation, priceImpact, rotationLabel } from "./rotation";

describe("errata word diff", () => {
  it("marks removed and added words", () => {
    const d = wordDiff("When you play me, draw 2 cards.", "When you play me, draw 1 card.");
    expect(d.filter((p) => p.type === "del").map((p) => p.text)).toEqual(["2", "cards."]);
    expect(d.filter((p) => p.type === "add").map((p) => p.text)).toEqual(["1", "card."]);
    expect(d.filter((p) => p.type !== "add").map((p) => p.text).join("")).toBe("When you play me, draw 2 cards.");
    expect(d.filter((p) => p.type !== "del").map((p) => p.text).join("")).toBe("When you play me, draw 1 card.");
  });
  it("handles identical and empty texts", () => {
    expect(wordDiff("Same text", "Same text")).toEqual([{ type: "same", text: "Same text" }]);
    expect(wordDiff("", "New")).toEqual([{ type: "add", text: "New" }]);
  });
});

describe("rotation", () => {
  it("counts whole months", () => {
    expect(monthsUntil("2026-10-26", "2028-01-01")).toBe(14);
    expect(monthsUntil("2026-10-26", "2026-11-26")).toBe(1);
    expect(monthsUntil("2026-10-26", "2026-11-25")).toBe(0);
  });
  it("labels", () => {
    expect(rotationLabel("2026-10-26", "2028-01-01")).toBe("rotates in 14 months");
    expect(rotationLabel("2026-10-26", "2026-11-27")).toBe("rotates in 1 month");
    expect(rotationLabel("2026-10-26", "2026-11-10")).toBe("rotates this month");
    expect(rotationLabel("2026-10-26", "2026-10-01")).toBe("rotated 2026-10-01");
    expect(rotationLabel("2026-10-26", "2028-01-01", true)).toBe("rotate in 14 months");
  });
  it("finds the next rotation", () => {
    expect(nextRotation("2026-10-26", [null, "2028-01-01", "2027-06-01", "2026-01-01"])).toBe("2027-06-01");
    expect(nextRotation("2026-10-26", [null])).toBeNull();
  });
  it("price impact: 30-day averages before and after", () => {
    const s = [
      { day: "2026-09-01", amount: 1000 },
      { day: "2026-09-20", amount: 1200 },
      { day: "2026-10-01", amount: 500 },
      { day: "2026-10-15", amount: 700 },
      { day: "2026-12-30", amount: 9999 },
    ];
    expect(priceImpact(s, "2026-10-01")).toEqual({ before: 1100, after: 600, changePct: (600 - 1100) / 11, pointsBefore: 2, pointsAfter: 2 });
  });
});
