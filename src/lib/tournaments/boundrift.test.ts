import { beforeEach, describe, expect, it, vi } from "vitest";
import { BoundriftError, clearBoundriftCache, getDeck, getEvent, legendSlug, parseDeck, parseEvent, parseStandings, recentEvents, topDecks } from "./boundrift";
import { resolveEntries, splitCode } from "./resolve";

const NOW = Date.parse("2026-12-15T00:00:00Z");
const ev = (id: number, start: string, extra: object = {}) => ({
  id,
  name: `Event ${id}`,
  nameEn: null,
  location: "3150 Paradise Rd, Las Vegas, NV 89109, USA",
  startDatetime: start,
  lifecycleStatus: "EVENT_FINISHED",
  startingPlayerCount: 367,
  registeredUserCount: 396,
  externalUrl: "https://events.playriftbound.com/en-US/events/1",
  source: "playriftbound",
  eventCategory: "regional",
  storeName: null,
  ...extra,
});
const deckJson = {
  name: "Kai'Sa, Daughter of the Void",
  legend: { id: 15, name: "Kai'Sa, Daughter of the Void" },
  sections: [
    { type: "legend", name: "Legend", cards: [{ code: "OGN-247/298", name: "Daughter of the Void", quantity: 1 }] },
    { type: "champion", name: "Champion", cards: [{ code: "OGN-039/298", name: "Kai'Sa, Survivor", quantity: 1 }] },
    { type: "battlefield", name: "Battlefields", cards: [{ code: "OGN-296/298", name: "Void Gate", quantity: 1 }] },
    { type: "main", name: "Main Deck", cards: [{ code: "RAD-003/167", name: "Bilgewater Tracker", quantity: 3 }] },
    { type: "rune_pool", name: "Rune Pool", cards: [{ code: "OGN-007/298", name: "Fury Rune", quantity: 7 }] },
    { type: "sideboard", name: "Sideboard", cards: [{ code: "VEN-003/166", name: "Brittle Steel", quantity: 1 }] },
    { type: "considering", name: "Considering", cards: [{ code: "OGN-001/298", name: "Maybe", quantity: 1 }] },
  ],
};

function fakeFetch(routes: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const path = url.replace(/^https:\/\/boundrift\.com\/api/, "");
    const key = Object.keys(routes).find((k) => path === k || (k.endsWith("*") && path.startsWith(k.slice(0, -1))));
    if (!key) return new Response("{}", { status: 404 });
    const body = routes[key];
    if (typeof body === "number") return new Response("{}", { status: body });
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

beforeEach(() => clearBoundriftCache());

describe("parsing", () => {
  it("reads an event", () => {
    expect(parseEvent(ev(1, "2026-12-11T19:00:00.000Z", { nameEn: "English name", storeName: "LVCC" }))).toMatchObject({
      id: "1",
      name: "English name",
      players: 367,
      place: "LVCC · 3150 Paradise Rd, Las Vegas, NV 89109, USA",
      category: "regional",
      source: "playriftbound",
      live: false,
    });
    expect(parseEvent({ id: 1 })).toBeNull();
  });
  it("reads standings", () => {
    const r = parseStandings({ provisional: false, standings: [{ rank: 1, wins: 8, losses: 0, draws: 2, playerId: -267664496, username: "Peter Kirk", legendName: "Kai'Sa, Daughter of the Void", hasDeck: true }, { rank: 2 }] });
    expect(r.standings).toEqual([{ rank: 1, playerId: "-267664496", name: "Peter Kirk", wins: 8, losses: 0, draws: 2, legend: "Kai'Sa, Daughter of the Void", hasDeck: true }]);
  });
  it("reads a deck's sections, drops 'considering' and the set size from codes", () => {
    const d = parseDeck(deckJson)!;
    expect(d.legend).toBe("Kai'Sa, Daughter of the Void");
    expect(d.zones.LEGEND).toEqual([{ name: "Daughter of the Void", code: "OGN-247", count: 1 }]);
    expect(d.zones.MAIN).toEqual([{ name: "Bilgewater Tracker", code: "RAD-003", count: 3 }]);
    expect(d.zones.RUNES?.[0].count).toBe(7);
    expect(d.zones.BATTLEFIELDS?.[0].code).toBe("OGN-296");
    expect(d.zones.SIDEBOARD?.[0].name).toBe("Brittle Steel");
    expect(JSON.stringify(d)).not.toContain("Maybe");
    expect(parseDeck({ sections: [] })).toBeNull();
  });
  it("keeps one Chosen Champion and moves the extra copies to the main deck", () => {
    const d = parseDeck({ sections: [
      { type: "champion", cards: [{ code: "SFD-071/221", name: "Vex - Apathetic", quantity: 2 }] },
      { type: "main", cards: [{ code: "OGN-001/298", name: "Steel Paws", quantity: 3 }] },
    ] })!;
    expect(d.zones.CHAMPION).toEqual([{ name: "Vex - Apathetic", code: "SFD-071", count: 1 }]);
    expect(d.zones.MAIN).toEqual([{ name: "Vex - Apathetic", code: "SFD-071", count: 1 }, { name: "Steel Paws", code: "OGN-001", count: 3 }]);
    const merged = parseDeck({ sections: [
      { type: "champion", cards: [{ code: "SFD-071", name: "Vex - Apathetic", quantity: 3 }] },
      { type: "main", cards: [{ code: "SFD-071", name: "Vex - Apathetic", quantity: 0 }, { code: "SFD-071", name: "Vex - Apathetic", quantity: 1 }] },
    ] })!;
    expect(merged.zones.CHAMPION?.[0].count).toBe(1);
    expect(merged.zones.MAIN).toEqual([{ name: "Vex - Apathetic", code: "SFD-071", count: 3 }]);
  });
  it("makes BoundRift's legend slugs", () => {
    expect(legendSlug("Kai'Sa, Daughter of the Void")).toBe("kai-sa-daughter-of-the-void");
    expect(legendSlug("Irelia, Blade Dancer")).toBe("irelia-blade-dancer");
  });
  it("splits collector codes", () => {
    expect(splitCode("RAD-003")).toEqual({ set: "RAD", number: 3 });
    expect(splitCode("OGN-R01")).toBeNull();
  });
});

describe("resolveEntries", () => {
  it("matches by code, then name, and keeps sections", () => {
    const d = parseDeck(deckJson)!;
    const types: Record<string, string> = { "OGN-247": "Legend", "OGN-039": "Unit", "OGN-296": "Battlefield", "RAD-003": "Unit", "OGN-007": "Rune" };
    const r = resolveEntries(
      d.zones,
      (code) => (code && types[code] ? { cardId: code, type: types[code] } : null),
      () => ({ suggestions: [] }),
    );
    expect(r.lines.map((l) => [l.cardId, l.section, l.quantity])).toEqual([
      ["OGN-247", "LEGEND", 1],
      ["OGN-039", "CHAMPION", 1],
      ["RAD-003", "MAIN", 3],
      ["OGN-296", "BATTLEFIELDS", 1],
      ["OGN-007", "RUNES", 7],
    ]);
    expect(r.unrecognized).toMatchObject([{ name: "Brittle Steel", sectionHint: "SIDEBOARD" }]);
  });
});

describe("API calls", () => {
  it("lists recent finished events newest first and caches", async () => {
    const f = fakeFetch({
      "/events": [ev(1, "2026-12-01T00:00:00Z"), ev(2, "2026-12-11T00:00:00Z"), ev(3, "2026-08-01T00:00:00Z"), ev(4, "2027-01-20T00:00:00Z"), ev(5, "2026-12-05T00:00:00Z", { lifecycleStatus: "EVENT_CANCELLED" })],
    });
    const list = await recentEvents({ fetchImpl: f, now: NOW });
    expect(list.map((e) => e.id)).toEqual(["2", "1"]);
    await recentEvents({ fetchImpl: f, now: NOW });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("loads an event with standings, and a deck; unknown ones are null", async () => {
    const f = fakeFetch({ "/events/7": ev(7, "2026-12-11T00:00:00Z"), "/events/7/standings": { standings: [{ rank: 1, playerId: 9, username: "A", hasDeck: true }] }, "/events/7/players/9/deck": deckJson });
    expect((await getEvent("7", { fetchImpl: f }))?.standings[0].playerId).toBe("9");
    expect((await getDeck("7", "9", { fetchImpl: f }))?.zones.MAIN?.length).toBe(1);
    expect(await getDeck("7", "10", { fetchImpl: f })).toBeNull();
    expect(await getEvent("8", { fetchImpl: f })).toBeNull();
    expect(await getEvent("../x", { fetchImpl: f })).toBeNull();
  });
  it("asks for top-8 lists of the window, by Legend slug", async () => {
    const f = fakeFetch({ "/stats/deck-set*": { coverage: { eventsWithLists: 2 }, totalLists: 1, legends: [{ legendName: "Kai'Sa, Daughter of the Void", lists: 1 }], lists: [{ eventId: 7, eventName: "E", playerId: 9, playerName: "A", legendName: "Kai'Sa, Daughter of the Void", rank: 1, wins: 8, losses: 0, draws: 2 }] } });
    const r = await topDecks({ legend: "Kai'Sa, Daughter of the Void", minPlayers: 32 }, { fetchImpl: f, now: NOW });
    const url = new URL(String(f.mock.calls[0][0]));
    expect(Object.fromEntries(url.searchParams)).toEqual({ start_date_after: "2026-10-16", cohort: "top8", legend: "kai-sa-daughter-of-the-void", min_players: "32" });
    expect(r).toMatchObject({ total: 1, eventsWithLists: 2, rows: [{ eventId: "7", playerId: "9", rank: 1 }] });
  });
  it("explains rate limits and outages", async () => {
    await expect(recentEvents({ fetchImpl: fakeFetch({ "/events": 429 }) })).rejects.toThrow(/busy/);
    await expect(recentEvents({ fetchImpl: fakeFetch({ "/events": 500 }) })).rejects.toBeInstanceOf(BoundriftError);
  });
});
