// Riftbound tournaments, standings and decklists from BoundRift's public read-only API
// (https://boundrift.com/llms.txt — no key needed). BoundRift gathers events from Riot's PlayRiftbound
// platform, UVS Games, TopDeck.gg and China's official events. Not every event publishes decklists:
// PlayRiftbound events never do, so those show standings only.
//
// Answers are kept in memory for a while, which keeps pages fast and well inside BoundRift's per-IP
// rate limit. Failures are never cached.

export const BOUNDRIFT_URL = "https://boundrift.com";
// BOUNDRIFT_API_URL only points tests at a stand-in server.
const api = () => (process.env.BOUNDRIFT_API_URL || `${BOUNDRIFT_URL}/api`).replace(/\/$/, "");
export const WINDOW_DAYS = 60;
const LIST_TTL = 20 * 60 * 1000;
const STATS_TTL = 60 * 60 * 1000; // the pooled deck list is slow to build upstream (~4 s)
const DECK_TTL = 6 * 60 * 60 * 1000;

export type Zone = "LEGEND" | "CHAMPION" | "MAIN" | "RUNES" | "BATTLEFIELDS" | "SIDEBOARD";
export type DeckZones = Partial<Record<Zone, DeckEntry[]>>;

export interface DeckEntry {
  name: string;
  code: string | null; // collector code without the set size: "RAD-003", "OGN-247"
  count: number;
}

export interface EventSummary {
  id: string;
  name: string;
  start: string; // ISO date-time
  players: number;
  place: string | null;
  category: string; // regional | showdown | skirmish | nexus_nights | open_play | other …
  source: string; // playriftbound | uvs | topdeck | loltcg
  sourceUrl: string | null;
  live: boolean;
}

export interface Standing {
  rank: number;
  playerId: string;
  name: string;
  wins: number;
  losses: number;
  draws: number;
  legend: string | null;
  hasDeck: boolean;
}

export interface EventDetail extends EventSummary {
  standings: Standing[];
  provisional: boolean;
}

export interface TopDeckRow {
  eventId: string;
  eventName: string;
  playerId: string;
  player: string;
  legend: string | null;
  rank: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface TopDecks {
  rows: TopDeckRow[];
  total: number;
  legends: { name: string; lists: number }[];
  eventsWithLists: number;
}

export class BoundriftError extends Error {}

const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const int = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
};

const ZONES: Record<string, Zone> = {
  legend: "LEGEND",
  champion: "CHAMPION",
  battlefield: "BATTLEFIELDS",
  battlefields: "BATTLEFIELDS",
  main: "MAIN",
  "main deck": "MAIN",
  rune_pool: "RUNES",
  "rune pool": "RUNES",
  runes: "RUNES",
  sideboard: "SIDEBOARD",
};

/** "irelia-blade-dancer" from "Irelia, Blade Dancer" — BoundRift's legend slugs. */
export function legendSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function parseEvent(raw: unknown): EventSummary | null {
  const e = rec(raw);
  const id = e && str(e.id);
  const name = e && (str(e.nameEn) ?? str(e.name));
  const start = e && str(e.startDatetime);
  if (!e || !id || !name || !start) return null;
  const store = str(e.storeName);
  const loc = str(e.location);
  return {
    id,
    name,
    start,
    players: int(e.startingPlayerCount) || int(e.registeredUserCount) || int(e.size),
    place: store && loc ? `${store} · ${loc}` : (store ?? loc),
    category: str(e.eventCategory) ?? "other",
    source: str(e.source) ?? "",
    sourceUrl: str(e.externalUrl),
    live: e.lifecycleStatus === "EVENT_IN_PROGRESS",
  };
}

export function parseStandings(raw: unknown): { standings: Standing[]; provisional: boolean } {
  const d = rec(raw);
  const rows = Array.isArray(d?.standings) ? d.standings : [];
  const standings: Standing[] = [];
  for (const r of rows) {
    const s = rec(r);
    const playerId = s && str(s.playerId);
    if (!s || !playerId) continue;
    standings.push({
      rank: int(s.rank) || standings.length + 1,
      playerId,
      name: str(s.username) ?? str(s.realName) ?? "Unknown player",
      wins: int(s.wins),
      losses: int(s.losses),
      draws: int(s.draws),
      legend: str(s.legendName),
      hasDeck: s.hasDeck === true,
    });
  }
  return { standings, provisional: d?.provisional === true };
}

/**
 * A deck has exactly one Chosen Champion. Some sources list every copy of the champion in that
 * zone (e.g. "2 Vex - Apathetic"); keep one there and move the rest into the main deck, where
 * the other copies are played.
 */
function oneChosenChampion(zones: DeckZones): void {
  const champs = zones.CHAMPION;
  if (!champs) return;
  const total = champs.reduce((n, e) => n + e.count, 0);
  if (total <= 1) return;
  let keep = 1;
  const main = (zones.MAIN ??= []);
  zones.CHAMPION = [];
  for (const e of champs) {
    const stay = Math.min(keep, e.count);
    keep -= stay;
    if (stay) zones.CHAMPION.push({ ...e, count: stay });
    const extra = e.count - stay;
    if (!extra) continue;
    const same = main.find((m) => (m.code && e.code ? m.code === e.code : m.name.toLowerCase() === e.name.toLowerCase()));
    if (same) same.count += extra;
    else main.unshift({ ...e, count: extra });
  }
}

/** A BoundRift deck ({ legend, sections: [{ type, cards: [{ code, name, quantity }] }] }) → zones. */
export function parseDeck(raw: unknown): { legend: string | null; zones: DeckZones } | null {
  const d = rec(raw);
  if (!d || !Array.isArray(d.sections)) return null;
  const zones: DeckZones = {};
  for (const s of d.sections) {
    const sec = rec(s);
    if (!sec || !Array.isArray(sec.cards)) continue;
    const label = (str(sec.type) ?? str(sec.name) ?? "").toLowerCase();
    if (label === "considering" || label === "maybeboard") continue;
    const zone = ZONES[label] ?? ZONES[(str(sec.name) ?? "").toLowerCase()] ?? "MAIN";
    for (const c of sec.cards) {
      const card = rec(c);
      const name = card && str(card.name);
      const count = card ? int(card.quantity) : 0;
      if (!name || !count) continue;
      const code = str(card.code)?.split("/")[0].toUpperCase() ?? null;
      (zones[zone] ??= []).push({ name, code, count });
    }
  }
  if (!Object.keys(zones).length) return null;
  oneChosenChampion(zones);
  return { legend: str(rec(d.legend)?.name) ?? str(d.name), zones };
}

type Fetch = typeof fetch;
const cache = new Map<string, { at: number; data: unknown }>();

/** GET a BoundRift path; null on 404. */
async function get(path: string, ttl: number, f: Fetch = fetch): Promise<unknown> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  let res: Response;
  try {
    res = await f(`${api()}${path}`, { headers: { Accept: "application/json", "User-Agent": "Niwarift/0.1" }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new BoundriftError("Couldn't reach BoundRift.");
  }
  if (res.status === 404) return null;
  if (res.status === 429) throw new BoundriftError("BoundRift is busy — try again in a minute.");
  if (!res.ok) throw new BoundriftError(`BoundRift answered ${res.status}.`);
  const data: unknown = await res.json();
  cache.set(path, { at: Date.now(), data });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return data;
}

const since = (now: number) => new Date(now - WINDOW_DAYS * 86_400_000);

/** Featured events (BoundRift's curated list plus every 100+ player event) of the last WINDOW_DAYS, newest first. */
export async function recentEvents(opts: { fetchImpl?: Fetch; now?: number } = {}): Promise<EventSummary[]> {
  const now = opts.now ?? Date.now();
  const raw = await get("/events", LIST_TTL, opts.fetchImpl);
  const from = since(now).getTime();
  return (Array.isArray(raw) ? raw : [])
    .filter((e) => rec(e)?.lifecycleStatus !== "EVENT_CANCELLED")
    .map(parseEvent)
    .filter((e): e is EventSummary => !!e && Date.parse(e.start) >= from && Date.parse(e.start) <= now)
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
}

/** Any event by name, city or short label ("RC Las Vegas"). Up to 10, past ones only. */
export async function searchEvents(q: string, opts: { fetchImpl?: Fetch; now?: number } = {}): Promise<EventSummary[]> {
  const now = opts.now ?? Date.now();
  const raw = rec(await get(`/events/search?q=${encodeURIComponent(q.slice(0, 80))}`, LIST_TTL, opts.fetchImpl));
  return (Array.isArray(raw?.results) ? raw.results : [])
    .map(parseEvent)
    .filter((e): e is EventSummary => !!e && Date.parse(e.start) <= now);
}

export async function getEvent(id: string, opts: { fetchImpl?: Fetch } = {}): Promise<EventDetail | null> {
  if (!/^-?\d{1,20}$/.test(id)) return null;
  const [raw, st] = await Promise.all([get(`/events/${id}`, LIST_TTL, opts.fetchImpl), get(`/events/${id}/standings`, LIST_TTL, opts.fetchImpl)]);
  const e = parseEvent(raw);
  if (!e) return null;
  return { ...e, ...parseStandings(st) };
}

export async function getDeck(eventId: string, playerId: string, opts: { fetchImpl?: Fetch } = {}) {
  if (!/^-?\d{1,20}$/.test(eventId) || !/^-?\d{1,20}$/.test(playerId)) return null;
  return parseDeck(await get(`/events/${eventId}/players/${playerId}/deck`, DECK_TTL, opts.fetchImpl));
}

/** Top-8 finishes with a published list, across every event of the last WINDOW_DAYS. */
export async function topDecks(filter: { legend?: string; minPlayers?: number }, opts: { fetchImpl?: Fetch; now?: number } = {}): Promise<TopDecks> {
  const p = new URLSearchParams({ start_date_after: since(opts.now ?? Date.now()).toISOString().slice(0, 10), cohort: "top8" });
  if (filter.legend) p.set("legend", legendSlug(filter.legend));
  if (filter.minPlayers) p.set("min_players", String(filter.minPlayers));
  const d = rec(await get(`/stats/deck-set?${p}`, STATS_TTL, opts.fetchImpl));
  const rows: TopDeckRow[] = [];
  for (const r of Array.isArray(d?.lists) ? d.lists : []) {
    const x = rec(r);
    const eventId = x && str(x.eventId);
    const playerId = x && str(x.playerId);
    if (!x || !eventId || !playerId) continue;
    rows.push({ eventId, eventName: str(x.eventName) ?? "Event", playerId, player: str(x.playerName) ?? "Unknown player", legend: str(x.legendName), rank: int(x.rank), wins: int(x.wins), losses: int(x.losses), draws: int(x.draws) });
  }
  const legends = (Array.isArray(d?.legends) ? d.legends : [])
    .map((l) => ({ name: str(rec(l)?.legendName) ?? "", lists: int(rec(l)?.lists) }))
    .filter((l) => l.name);
  return { rows, total: int(d?.totalLists) || rows.length, legends, eventsWithLists: int(rec(d?.coverage)?.eventsWithLists) };
}

export const SOURCE_LABEL: Record<string, string> = { playriftbound: "PlayRiftbound", uvs: "UVS Games", topdeck: "TopDeck.gg", loltcg: "China official" };

export const CATEGORY_LABEL: Record<string, string> = {
  regional: "Regional",
  showdown: "Showdown",
  skirmish: "Skirmish",
  nexus_nights: "Nexus Night",
  open_play: "Open play",
  other: "Other",
};

/** For tests. */
export function clearBoundriftCache() {
  cache.clear();
}
