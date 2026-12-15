// Card-list filters (Cards page): parsing from the URL, an in-memory index of every card's facets,
// matching and facet counts. Within a group the choices are OR'd (Fury or Calm); groups are AND'd.
import type { PrismaClient } from "@prisma/client";
import { banKey, OFFICIAL_BANS } from "@/config/banList";
import { cached } from "@/lib/prices/cache";

export const STATS = ["energy", "power", "might"] as const;
export type Stat = (typeof STATS)[number];
export type Range = { min: number | null; max: number | null };
export type Legality = "standard" | "banned";

export interface CardFilters {
  domain: string[];
  type: string[];
  set: string[];
  rarity: string[];
  keyword: string[];
  energy: Range;
  power: Range;
  might: Range;
  legal: Legality | null;
}

const LIST_KEYS = ["domain", "type", "set", "rarity", "keyword"] as const;
type ListKey = (typeof LIST_KEYS)[number];
const anyRange = (): Range => ({ min: null, max: null });

export const EMPTY_FILTERS: CardFilters = { domain: [], type: [], set: [], rarity: [], keyword: [], energy: anyRange(), power: anyRange(), might: anyRange(), legal: null };

const list = (v: string | undefined) => [...new Set((v ?? "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 50);
const num = (s: string | undefined) => (s && /^\d{1,2}$/.test(s) ? Number(s) : null);
function range(v: string | undefined): Range {
  const m = /^(\d{0,2})-(\d{0,2})$/.exec(v ?? "");
  if (!m) return anyRange();
  let [min, max] = [num(m[1]), num(m[2])];
  if (min != null && max != null && min > max) [min, max] = [max, min];
  return { min, max };
}

/** Reads ?domain=Fury,Calm&type=Unit&energy=2-5&legal=standard (single values from older links still work). */
export function parseCardFilters(sp: Record<string, string | undefined>): CardFilters {
  return {
    domain: list(sp.domain),
    type: list(sp.type),
    set: list(sp.set),
    rarity: list(sp.rarity),
    keyword: list(sp.keyword),
    energy: range(sp.energy),
    power: range(sp.power),
    might: range(sp.might),
    legal: sp.legal === "standard" || sp.legal === "banned" ? sp.legal : null,
  };
}

/** The URL parameters for filters (empty groups left out). */
export function filtersToParams(f: CardFilters): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of LIST_KEYS) out[k] = f[k].length ? f[k].join(",") : undefined;
  for (const s of STATS) out[s] = f[s].min == null && f[s].max == null ? undefined : `${f[s].min ?? ""}-${f[s].max ?? ""}`;
  out.legal = f.legal ?? undefined;
  return out;
}

export function activeFilterCount(f: CardFilters): number {
  return LIST_KEYS.reduce((n, k) => n + f[k].length, 0) + STATS.filter((s) => f[s].min != null || f[s].max != null).length + (f.legal ? 1 : 0);
}

export interface IndexedCard {
  id: string;
  name: string;
  type: string;
  domains: string[];
  rarity: string | null;
  energy: number | null;
  power: number | null;
  might: number | null;
  keywords: string[];
  sets: string[];
  standard: boolean;
  banned: boolean;
}

const split = (s: string) => s.split("|").filter(Boolean);

/** "[Assault 2]" → "Assault", "[deflect]" → "Deflect". */
export function keywordsOf(rich: string, plain: string): string[] {
  const out = new Set<string>();
  for (const m of `${rich} ${plain}`.matchAll(/\[([^\]]{2,30})\]/g)) {
    const k = m[1].replace(/<[^>]*>/g, "").replace(/[\s+-]*\d+$/, "").trim();
    if (!/^[A-Za-z][A-Za-z' -]*$/.test(k)) continue;
    out.add(k.charAt(0).toUpperCase() + k.slice(1).toLowerCase());
  }
  return [...out];
}

function bannedToday(today: string): Set<string> {
  return new Set(OFFICIAL_BANS.filter((b) => b.effectiveOn <= today).map((b) => banKey(b.name)));
}

/** Every card's facets, cached until the next sync (or 30 minutes). */
export function loadCardIndex(db: PrismaClient): Promise<IndexedCard[]> {
  return cached("cardFilterIndex", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const banned = bannedToday(today);
    const rows = await db.card.findMany({
      select: {
        id: true,
        name: true,
        type: true,
        domains: true,
        rarity: true,
        energy: true,
        power: true,
        might: true,
        rulesText: true,
        rulesTextRich: true,
        collectorNumber: true,
        riftboundId: true,
        set: { select: { code: true, standardLegal: true, releaseDate: true } },
        variants: { select: { set: { select: { code: true, standardLegal: true } } } },
      },
    });
    rows.sort(bySetAndNumber);
    return rows.map((r) => {
      const sets = new Map([[r.set.code, r.set.standardLegal], ...r.variants.map((v) => [v.set.code, v.set.standardLegal] as const)]);
      const isBanned = banned.has(banKey(r.name));
      return {
        id: r.id,
        name: r.name,
        type: r.type,
        domains: split(r.domains),
        rarity: r.rarity,
        energy: r.energy,
        power: r.power,
        might: r.might,
        keywords: keywordsOf(r.rulesTextRich, r.rulesText),
        sets: [...sets.keys()],
        standard: [...sets.values()].some(Boolean) && !isBanned,
        banned: isBanned,
      };
    });
  });
}

type Sortable = { name: string; collectorNumber: number | null; riftboundId: string | null; set: { code: string; releaseDate: Date | null } };

/** Set by release (undated promo sets last), then collector number (OGN-001, OGN-001a, OGN-002…), then name. */
export function bySetAndNumber(a: Sortable, b: Sortable): number {
  const ra = a.set.releaseDate?.getTime() ?? Infinity;
  const rb = b.set.releaseDate?.getTime() ?? Infinity;
  return (
    (ra === rb ? 0 : ra < rb ? -1 : 1) ||
    a.set.code.localeCompare(b.set.code) ||
    (a.collectorNumber ?? 1e9) - (b.collectorNumber ?? 1e9) ||
    (a.riftboundId ?? "").localeCompare(b.riftboundId ?? "", "en", { numeric: true }) ||
    a.name.localeCompare(b.name)
  );
}

function inRange(v: number | null, r: Range): boolean {
  if (r.min == null && r.max == null) return true;
  if (v == null) return false;
  return (r.min == null || v >= r.min) && (r.max == null || v <= r.max);
}

/** Whether a card passes every filter, optionally ignoring one group (for that group's own counts). */
export function matches(c: IndexedCard, f: CardFilters, ignore?: ListKey): boolean {
  if (ignore !== "domain" && f.domain.length && !f.domain.some((d) => c.domains.includes(d))) return false;
  if (ignore !== "type" && f.type.length && !f.type.includes(c.type)) return false;
  if (ignore !== "set" && f.set.length && !f.set.some((s) => c.sets.includes(s))) return false;
  if (ignore !== "rarity" && f.rarity.length && !(c.rarity && f.rarity.includes(c.rarity))) return false;
  if (ignore !== "keyword" && f.keyword.length && !f.keyword.some((k) => c.keywords.includes(k))) return false;
  if (!STATS.every((s) => inRange(c[s], f[s]))) return false;
  if (f.legal === "standard" && !c.standard) return false;
  if (f.legal === "banned" && !c.banned) return false;
  return true;
}

export interface Facets {
  domain: Record<string, number>;
  type: Record<string, number>;
  set: Record<string, number>;
  rarity: Record<string, number>;
  keyword: Record<string, number>;
  statMax: Record<Stat, number>;
}

/** How many cards each choice would show, given the other groups' choices. */
export function facetCounts(index: IndexedCard[], f: CardFilters): Facets {
  const out: Facets = { domain: {}, type: {}, set: {}, rarity: {}, keyword: {}, statMax: { energy: 0, power: 0, might: 0 } };
  const bump = (m: Record<string, number>, k: string) => (m[k] = (m[k] ?? 0) + 1);
  for (const c of index) {
    for (const s of STATS) if (c[s] != null && c[s]! > out.statMax[s]) out.statMax[s] = c[s]!;
    if (matches(c, f, "domain")) c.domains.forEach((d) => bump(out.domain, d));
    if (matches(c, f, "type")) bump(out.type, c.type);
    if (matches(c, f, "set")) c.sets.forEach((s) => bump(out.set, s));
    if (matches(c, f, "rarity") && c.rarity) bump(out.rarity, c.rarity);
    if (matches(c, f, "keyword")) c.keywords.forEach((k) => bump(out.keyword, k));
  }
  return out;
}

/** Ids of matching cards, in set and collector-number order. */
export function filterIds(index: IndexedCard[], f: CardFilters): string[] {
  return index.filter((c) => matches(c, f)).map((c) => c.id);
}
