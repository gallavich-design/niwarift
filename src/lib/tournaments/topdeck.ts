// Riftbound tournament results and decklists from TopDeck.gg's API (https://topdeck.gg/docs/tournaments-v2).
// The API needs a free key (TOPDECK_API_KEY), sent as the bare Authorization header. Its terms require a
// visible credit and link back, which every tournament page shows.
//
// One bulk call returns every Constructed event in a window with its standings and decklists, so the
// result is kept in memory for a few hours: that keeps pages fast and well inside the 5-a-minute limit.

export const TOPDECK_URL = "https://topdeck.gg";
// TOPDECK_API_URL only points tests at a stand-in server.
const api = () => process.env.TOPDECK_API_URL || "https://topdeck.gg/api/v2/tournaments";
export const WINDOW_DAYS = 60;
const TTL_MS = 3 * 60 * 60 * 1000;

export type Zone = "LEGEND" | "CHAMPION" | "MAIN" | "RUNES" | "BATTLEFIELDS" | "SIDEBOARD";

export interface DeckEntry {
  name: string;
  code: string | null; // collector code, e.g. "OGN-001" or "OGS-019a"
  count: number;
}

export interface Standing {
  rank: number;
  id: string; // TopDeck's player id; "r<rank>" when the event has none
  name: string;
  wins: number;
  losses: number;
  draws: number;
  legend: string | null;
  deck: Partial<Record<Zone, DeckEntry[]>> | null;
}

export interface Tournament {
  tid: string;
  name: string;
  startDate: number; // unix seconds
  format: string;
  swissRounds: number;
  topCut: number;
  city: string | null;
  country: string | null;
  place: string | null;
  standings: Standing[];
}

const ZONES: Record<string, Zone> = {
  legend: "LEGEND",
  legends: "LEGEND",
  champion: "CHAMPION",
  "chosen champion": "CHAMPION",
  runes: "RUNES",
  rune: "RUNES",
  "rune pool": "RUNES",
  "rune deck": "RUNES",
  battlefields: "BATTLEFIELDS",
  battlefield: "BATTLEFIELDS",
  mainboard: "MAIN",
  main: "MAIN",
  "main deck": "MAIN",
  maindeck: "MAIN",
  sideboard: "SIDEBOARD",
};

const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const int = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
};

/** TopDeck's structured deck ({ Legend: { "Name": { id, count } }, Mainboard: …, metadata }) → zones. */
export function parseDeckObj(raw: unknown): Standing["deck"] {
  const obj = rec(raw);
  if (!obj) return null;
  const deck: Partial<Record<Zone, DeckEntry[]>> = {};
  for (const [label, cards] of Object.entries(obj)) {
    const zone = ZONES[label.trim().toLowerCase()];
    const entries = rec(cards);
    // An unknown zone label still holds cards: keep them in the main deck rather than lose them.
    if (!entries || label.trim().toLowerCase() === "metadata") continue;
    const into = zone ?? "MAIN";
    for (const [name, detail] of Object.entries(entries)) {
      const d = rec(detail);
      const count = int(d ? d.count : detail);
      if (!count || !name.trim()) continue;
      (deck[into] ??= []).push({ name: name.trim(), code: str(d?.id)?.toUpperCase() ?? null, count });
    }
  }
  return Object.keys(deck).length ? deck : null;
}

export function parseTournament(raw: unknown): Tournament | null {
  const t = rec(raw);
  if (!t) return null;
  const tid = str(t.TID) ?? str(t.tid);
  const name = str(t.tournamentName) ?? str(t.name);
  const startDate = int(t.startDate);
  if (!tid || !name || !startDate) return null;
  const ev = rec(t.eventData) ?? {};
  const standings: Standing[] = [];
  for (const s of Array.isArray(t.standings) ? t.standings : []) {
    const r = rec(s);
    const player = r && str(r.name);
    if (!r || !player) continue;
    const rank = int(r.standing) || standings.length + 1;
    standings.push({
      rank,
      id: str(r.id) ?? `r${rank}`,
      name: player,
      wins: int(r.wins),
      losses: int(r.losses),
      draws: int(r.draws),
      legend: str(r.leader),
      deck: parseDeckObj(r.deckObj),
    });
  }
  const city = str(ev.city);
  const country = str(ev.country);
  return {
    tid,
    name,
    startDate,
    format: str(t.format) ?? "Constructed",
    swissRounds: int(t.swissNum),
    topCut: int(t.topCut),
    city,
    country,
    place: str(ev.address),
    standings,
  };
}

/** Where an event was, as short as it can be said. */
export function placeOf(t: Pick<Tournament, "city" | "country" | "place">): string | null {
  const parts = [t.city, t.country].filter(Boolean);
  return parts.length ? parts.join(", ") : t.place;
}

export function deckCount(t: Tournament): number {
  return t.standings.filter((s) => s.deck).length;
}

export function topdeckKey(): string | null {
  return process.env.TOPDECK_API_KEY?.trim() || null;
}

export class TopdeckError extends Error {}

type Fetch = typeof fetch;

async function post(body: object, key: string, f: Fetch): Promise<Tournament[]> {
  const res = await f(api(), {
    method: "POST",
    headers: { Authorization: key, "Content-Type": "application/json", "User-Agent": "Niwarift/0.1" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401 || res.status === 403) throw new TopdeckError("TopDeck.gg didn't accept the API key.");
  if (res.status === 429) throw new TopdeckError("TopDeck.gg is busy — try again in a minute.");
  if (!res.ok) throw new TopdeckError(`TopDeck.gg answered ${res.status}.`);
  const data: unknown = await res.json();
  return (Array.isArray(data) ? data : []).map(parseTournament).filter((t): t is Tournament => !!t);
}

const COLUMNS = ["name", "id", "decklist", "wins", "draws", "losses"];

let cache: { at: number; list: Tournament[] } | null = null;
let inflight: Promise<Tournament[]> | null = null;
const single = new Map<string, { at: number; t: Tournament | null }>();

/** Every Riftbound Constructed event of the last WINDOW_DAYS, newest first. */
export async function recentTournaments(opts: { fresh?: boolean; fetchImpl?: Fetch } = {}): Promise<Tournament[]> {
  const key = topdeckKey();
  if (!key) throw new TopdeckError("No TopDeck.gg API key is set.");
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.list;
  inflight ??= post({ game: "Riftbound", format: "Constructed", last: WINDOW_DAYS, columns: COLUMNS }, key, opts.fetchImpl ?? fetch)
    .then((list) => {
      list.sort((a, b) => b.startDate - a.startDate);
      cache = { at: Date.now(), list };
      return list;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** One event: from the recent list when it's there, else asked for by id (older events). */
export async function getTournament(tid: string, opts: { fetchImpl?: Fetch } = {}): Promise<Tournament | null> {
  const recent = await recentTournaments(opts);
  const hit = recent.find((t) => t.tid === tid);
  if (hit) return hit;
  const s = single.get(tid);
  if (s && Date.now() - s.at < TTL_MS) return s.t;
  const key = topdeckKey()!;
  const [t] = await post({ TID: tid, columns: COLUMNS }, key, opts.fetchImpl ?? fetch);
  const found = t && t.tid === tid ? t : null;
  single.set(tid, { at: Date.now(), t: found });
  return found;
}

/** For tests. */
export function clearTopdeckCache() {
  cache = null;
  inflight = null;
  single.clear();
}
