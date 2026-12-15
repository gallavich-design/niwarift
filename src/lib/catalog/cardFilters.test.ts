import { describe, expect, it } from "vitest";
import { activeFilterCount, EMPTY_FILTERS, facetCounts, filterIds, filtersToParams, keywordsOf, parseCardFilters, type IndexedCard } from "./cardFilters";

const card = (over: Partial<IndexedCard>): IndexedCard => ({ id: "x", name: "X", type: "Unit", domains: [], rarity: "Common", energy: 2, power: 0, might: 2, keywords: [], sets: ["OGN"], standard: true, banned: false, ...over });
const index = [
  card({ id: "a", domains: ["Fury"], energy: 1, keywords: ["Assault"], rarity: "Rare" }),
  card({ id: "b", domains: ["Calm"], energy: 4, type: "Spell", might: null, keywords: ["Reaction"] }),
  card({ id: "c", domains: ["Fury", "Mind"], energy: 6, sets: ["SFD"], banned: true, standard: false }),
];

describe("card filters", () => {
  it("reads and writes the URL, old single values included", () => {
    const f = parseCardFilters({ domain: "Fury,Calm", type: "Unit", energy: "5-2", legal: "standard", might: "x" });
    expect(f.domain).toEqual(["Fury", "Calm"]);
    expect(f.energy).toEqual({ min: 2, max: 5 });
    expect(f.might).toEqual({ min: null, max: null });
    expect(filtersToParams(f)).toMatchObject({ domain: "Fury,Calm", type: "Unit", energy: "2-5", legal: "standard", might: undefined });
    expect(parseCardFilters(filtersToParams(f) as Record<string, string>)).toEqual(f);
    expect(activeFilterCount(f)).toBe(5);
    expect(parseCardFilters({ energy: "3-" }).energy).toEqual({ min: 3, max: null });
  });

  it("ORs within a group and ANDs across groups", () => {
    expect(filterIds(index, { ...EMPTY_FILTERS, domain: ["Calm", "Mind"] })).toEqual(["b", "c"]);
    expect(filterIds(index, { ...EMPTY_FILTERS, domain: ["Fury"], energy: { min: 5, max: null } })).toEqual(["c"]);
    expect(filterIds(index, { ...EMPTY_FILTERS, keyword: ["Reaction"] })).toEqual(["b"]);
    expect(filterIds(index, { ...EMPTY_FILTERS, might: { min: 0, max: 3 } })).toEqual(["a", "c"]);
    expect(filterIds(index, { ...EMPTY_FILTERS, legal: "banned" })).toEqual(["c"]);
    expect(filterIds(index, { ...EMPTY_FILTERS, legal: "standard", set: ["OGN"] })).toEqual(["a", "b"]);
  });

  it("counts each group as if its own choices were cleared", () => {
    const f = facetCounts(index, { ...EMPTY_FILTERS, domain: ["Fury"], type: ["Unit"] });
    expect(f.domain).toEqual({ Fury: 2, Mind: 1 }); // type=Unit applied, domain ignored
    expect(f.type).toEqual({ Unit: 2 }); // domain=Fury applied
    expect(f.statMax.energy).toBe(6);
  });

  it("finds keywords in rules text", () => {
    expect(keywordsOf("<p>[Assault 2] [Deflect]</p>", "[ganking] [+1]")).toEqual(["Assault", "Deflect", "Ganking"]);
  });
});

describe("default card order", () => {
  it("sorts by set release, then collector number, then suffix", async () => {
    const { bySetAndNumber } = await import("./cardFilters");
    const ogn = { code: "OGN", releaseDate: new Date("2025-10-31") };
    const sfd = { code: "SFD", releaseDate: new Date("2026-02-13") };
    const pr = { code: "PR", releaseDate: null };
    const rows = [
      { name: "Z", collectorNumber: 2, riftboundId: "sfd-002", set: sfd },
      { name: "P", collectorNumber: 1, riftboundId: "pr-001", set: pr },
      { name: "B", collectorNumber: 1, riftboundId: "ogn-001a", set: ogn },
      { name: "C", collectorNumber: 10, riftboundId: "ogn-010", set: ogn },
      { name: "A", collectorNumber: 1, riftboundId: "ogn-001", set: ogn },
      { name: "D", collectorNumber: 2, riftboundId: "ogn-002", set: ogn },
    ];
    expect(rows.sort(bySetAndNumber).map((r) => r.name)).toEqual(["A", "B", "D", "C", "Z", "P"]);
  });
});
