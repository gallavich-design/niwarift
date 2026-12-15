// Official errata from Riot's Riftbound news (playriftbound.com). Every errata post lists each card as
//   <card name> / [NEW TEXT] / …new text… / ▲ / [OLD TEXT] / …old text…
// and ends at "Related Articles". The daily card sync reads the news index, opens every post whose
// address mentions "errata", and saves each card's change as an ERRATA ruling (once).

import type { PrismaClient } from "@prisma/client";
import { banKey } from "@/config/banList";
import { dayToDate } from "@/config/app";
import { AUTO_ERRATA_SUMMARY } from "./autoErrata";

export const RIOT_NEWS_URL = "https://playriftbound.com/en-us/news/";
const ORIGIN = "https://playriftbound.com";

export interface ErrataEntry {
  name: string;
  newText: string;
  oldText: string;
}

export interface ErrataPost {
  url: string;
  title: string;
  publishedOn: string | null; // YYYY-MM-DD
  entries: ErrataEntry[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Visible text of a page, one trimmed non-empty line per block. */
export function htmlToLines(html: string): string[] {
  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(br|\/p|\/h\d|\/li|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decode(text)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Addresses of every errata post linked from the news index. */
export function findErrataPosts(newsHtml: string): string[] {
  const urls = new Set<string>();
  for (const m of newsHtml.matchAll(/["'](\/en-us\/news\/[a-z0-9-]+\/[a-z0-9-]*errata[a-z0-9-]*)\/?["']/gi)) urls.add(`${ORIGIN}${m[1]}/`);
  return [...urls];
}

const NEW = "[NEW TEXT]";
const OLD = "[OLD TEXT]";
const ARROW = /^[▲△↑]$/;
const END = "Related Articles";
// A text line ends like a sentence or a keyword; anything else trailing an old text is a heading
// ("Radiance Cards") that belongs to the next part of the post.
const looksLikeText = (l: string) => /[.)\]!?:"”’]$/.test(l);

export function parseErrataPost(html: string, url = ""): ErrataPost {
  const all = htmlToLines(html);
  const end = all.indexOf(END);
  const lines = end >= 0 ? all.slice(0, end) : all;
  const date = html.match(/(20\d\d-\d\d-\d\d)T\d\d:\d\d/);
  const entries: ErrataEntry[] = [];
  const starts = lines.flatMap((l, i) => (l === NEW && i > 0 ? [i] : []));
  starts.forEach((s, k) => {
    const name = lines[s - 1];
    const stop = k + 1 < starts.length ? starts[k + 1] - 1 : lines.length; // next entry's name line
    const block = lines.slice(s + 1, stop);
    const o = block.indexOf(OLD);
    if (o < 0) return;
    const newText = block.slice(0, o).filter((l) => !ARROW.test(l));
    const oldText = block.slice(o + 1);
    while (oldText.length && !looksLikeText(oldText[oldText.length - 1])) oldText.pop();
    if (name && newText.length && oldText.length) entries.push({ name, newText: newText.join("\n"), oldText: oldText.join("\n") });
  });
  return { url, title: lines[0] ?? "", publishedOn: date ? date[1] : null, entries };
}

export interface RiotErrataResult {
  posts: number;
  found: number;
  recorded: number;
  unmatched: string[]; // card names not found in the catalogue (saved anyway, without a card link)
}

type Fetch = (url: string) => Promise<string>;
const defaultFetch: Fetch = async (url) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "Niwarift/0.1", Accept: "text/html" } });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
};

/** Card id for an errata name: exact (loose) name match, else the one card whose name ends with it. */
export function matchCard(name: string, cards: { id: string; name: string }[]): string | null {
  const k = banKey(name);
  const exact = cards.filter((c) => banKey(c.name) === k);
  if (exact.length) return exact[0].id;
  const tail = cards.filter((c) => banKey(c.name).endsWith(` ${k}`));
  return tail.length === 1 ? tail[0].id : null;
}

/** Reads Riot's errata posts and saves any change not saved before. Safe to run daily. */
export async function syncRiotErrata(db: PrismaClient, fetchHtml: Fetch = defaultFetch): Promise<RiotErrataResult> {
  const postUrls = findErrataPosts(await fetchHtml(RIOT_NEWS_URL));
  const cards = await db.card.findMany({ select: { id: true, name: true } });
  const result: RiotErrataResult = { posts: postUrls.length, found: 0, recorded: 0, unmatched: [] };
  for (const url of postUrls) {
    const post = parseErrataPost(await fetchHtml(url), url);
    const day = post.publishedOn ? dayToDate(post.publishedOn) : new Date();
    for (const e of post.entries) {
      result.found++;
      const cardId = matchCard(e.name, cards);
      const exists = await db.rulingEvent.findFirst({ where: { type: "ERRATA", sourceUrl: url, title: e.name }, select: { id: true, _count: { select: { cards: true } } } });
      if (exists) {
        // Saved before the card reached the catalogue: link it now.
        if (cardId && exists._count.cards === 0) await db.rulingEventCard.create({ data: { rulingId: exists.id, cardId } });
        continue;
      }
      if (!cardId) result.unmatched.push(e.name);
      await db.rulingEvent.create({
        data: {
          type: "ERRATA",
          title: e.name,
          effectiveOn: day,
          summary: post.title,
          oldText: e.oldText,
          newText: e.newText,
          sourceUrl: url,
          cards: cardId ? { create: [{ cardId }] } : undefined,
        },
      });
      // The official entry replaces one the card sync spotted for the same card around then.
      if (cardId) {
        const near = 120 * 86_400_000;
        await db.rulingEvent.deleteMany({
          where: { type: "ERRATA", summary: AUTO_ERRATA_SUMMARY, cards: { some: { cardId } }, effectiveOn: { gte: new Date(day.getTime() - near), lte: new Date(day.getTime() + near) } },
        });
      }
      result.recorded++;
    }
  }
  return result;
}
