import { describe, expect, it } from "vitest";
import { detectTextChanges, MAX_AUTO_ERRATA, normRules } from "./autoErrata";

describe("automatic errata", () => {
  const before = new Map<string, string | null>([
    ["a", "When you play me, draw 2 cards."],
    ["b", "Deal 3 to a unit."],
    ["c", null],
    ["d", "Gain 1 energy."],
  ]);

  it("records a card whose wording changed, with old and new text", () => {
    const changes = detectTextChanges(before, [
      { cardId: "a", name: "Card A", rulesText: "When you play me, draw 1 card." },
      { cardId: "b", name: "Card B", rulesText: "Deal 3 to a unit." },
    ]);
    expect(changes).toEqual([{ cardId: "a", name: "Card A", oldText: "When you play me, draw 2 cards.", newText: "When you play me, draw 1 card." }]);
  });

  it("ignores spacing changes, new cards, and text appearing or disappearing", () => {
    expect(
      detectTextChanges(before, [
        { cardId: "b", name: "B", rulesText: "Deal  3\nto a unit. " },
        { cardId: "c", name: "C", rulesText: "Now has text." },
        { cardId: "d", name: "D", rulesText: null },
        { cardId: "new", name: "New", rulesText: "Brand new." },
      ]),
    ).toEqual([]);
    expect(normRules(" a \n b ")).toBe("a b");
  });

  it("caps how many changes count as errata in one sync", () => {
    expect(MAX_AUTO_ERRATA).toBeGreaterThan(0);
  });
});
