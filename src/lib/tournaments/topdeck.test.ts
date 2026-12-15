import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTopdeckCache, getTournament, parseDeckObj, parseTournament, recentTournaments, TopdeckError } from "./topdeck";
import { resolveEntries, splitCode } from "./resolve";

const deckObj = {
  Legend: { "Jinx, Loose Cannon": { id: "OGN-251", count: 1 } },
  Champion: { "Jinx, Rebel": { id: "OGN-202", count: 1 } },
  Mainboard: { "Jinx, Rebel": { id: "OGN-202", count: 2 }, "Get Excited!": { id: "OGN-008", count: 3 } },
  Runes: { "Fury Rune": { id: "OGN-R01", count: 7 } },
  Battlefields: { "The Grand Plaza": { id: "OGN-288", count: 1 } },
  Sideboard: { "Falling Comet": { id: "SFD-010a", count: 2 } },
  metadata: { foo: 1 },
};

const raw = {
  TID: "abc",
  tournamentName: "Store Championship",
  startDate: 1765000000,
  format: "Constructed",
  swissNum: 5,
  topCut: 8,
  eventData: { city: "Bangkok", country: "Thailand" },
  standings: [
    { name: "Alice", id: "p1", wins: 5, losses: 0, draws: 0, leader: "Jinx, Loose Cannon", deckObj },
    { name: "Bob", id: "p2", wins: 4, losses: 1, draws: 0 },
  ],
};

describe("parseDeckObj", () => {
  it("splits TopDeck's zones and keeps codes", () => {
    const d = parseDeckObj(deckObj)!;
    expect(d.LEGEND).toEqual([{ name: "Jinx, Loose Cannon", code: "OGN-251", count: 1 }]);
    expect(d.CHAMPION?.[0].count).toBe(1);
    expect(d.MAIN?.map((e) => e.count)).toEqual([2, 3]);
    expect(d.RUNES?.[0]).toEqual({ name: "Fury Rune", code: "OGN-R01", count: 7 });
    expect(d.SIDEBOARD?.[0].code).toBe("SFD-010A");
    expect(Object.keys(d)).not.toContain("metadata");
  });
  it("is null without a deck", () => {
    expect(parseDeckObj(null)).toBeNull();
    expect(parseDeckObj({ Mainboard: {} })).toBeNull();
  });
});

describe("parseTournament", () => {
  it("reads an event and its standings in finishing order", () => {
    const t = parseTournament(raw)!;
    expect(t).toMatchObject({ tid: "abc", name: "Store Championship", city: "Bangkok", topCut: 8 });
    expect(t.standings.map((s) => [s.rank, s.id, s.legend, !!s.deck])).toEqual([
      [1, "p1", "Jinx, Loose Cannon", true],
      [2, "p2", null, false],
    ]);
  });
  it("skips rows it can't use", () => {
    expect(parseTournament({ tournamentName: "x" })).toBeNull();
  });
});

describe("splitCode", () => {
  it("reads collector codes", () => {
    expect(splitCode("OGN-001")).toEqual({ set: "OGN", number: 1 });
    expect(splitCode("sfd-123a")).toEqual({ set: "SFD", number: 123 });
    expect(splitCode("OGN-R01")).toBeNull();
    expect(splitCode(null)).toBeNull();
  });
});

describe("resolveEntries", () => {
  const d = parseDeckObj(deckObj)!;
  const types: Record<string, string> = { "OGN-251": "Legend", "OGN-202": "Unit", "OGN-008": "Spell", "OGN-288": "Battlefield" };
  it("matches by code, then by name, and keeps sections", () => {
    const r = resolveEntries(
      d,
      (code) => (code && types[code] ? { cardId: code, type: types[code] } : null),
      (name) => (name === "Fury Rune" ? { cardId: "rune", type: "Rune" } : { suggestions: [] }),
    );
    expect(r.lines).toEqual([
      { cardId: "OGN-251", section: "LEGEND", quantity: 1, proxyQuantity: 0 },
      { cardId: "OGN-202", section: "CHAMPION", quantity: 1, proxyQuantity: 0 },
      { cardId: "OGN-202", section: "MAIN", quantity: 2, proxyQuantity: 0 },
      { cardId: "OGN-008", section: "MAIN", quantity: 3, proxyQuantity: 0 },
      { cardId: "OGN-288", section: "BATTLEFIELDS", quantity: 1, proxyQuantity: 0 },
      { cardId: "rune", section: "RUNES", quantity: 7, proxyQuantity: 0 },
    ]);
    expect(r.unrecognized).toMatchObject([{ name: "Falling Comet", quantity: 2, sectionHint: "SIDEBOARD" }]);
  });
});

describe("recentTournaments", () => {
  const ok = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
  beforeEach(() => {
    clearTopdeckCache();
    vi.stubEnv("TOPDECK_API_KEY", "k");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends the bare key, sorts newest first and caches", async () => {
    const f = ok([raw, { ...raw, TID: "new", startDate: 1766000000 }]);
    const list = await recentTournaments({ fetchImpl: f as unknown as typeof fetch });
    expect(list.map((t) => t.tid)).toEqual(["new", "abc"]);
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("k");
    expect(JSON.parse(String(init.body))).toMatchObject({ game: "Riftbound", format: "Constructed" });
    await recentTournaments({ fetchImpl: f as unknown as typeof fetch });
    expect(f).toHaveBeenCalledTimes(1);
    expect((await getTournament("abc", { fetchImpl: f as unknown as typeof fetch }))?.name).toBe("Store Championship");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("explains a rejected key", async () => {
    const f = vi.fn(async () => new Response('{"error":"Invalid API key"}', { status: 401 }));
    await expect(recentTournaments({ fetchImpl: f as unknown as typeof fetch })).rejects.toBeInstanceOf(TopdeckError);
  });
  it("needs a key", async () => {
    vi.stubEnv("TOPDECK_API_KEY", "");
    await expect(recentTournaments()).rejects.toThrow(/API key/);
  });
});
