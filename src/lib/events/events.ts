// Events you track — Bangkok first. Pure helpers (dates, grouping, calendar file, results) so they're testable.
// Times are entered and shown in Bangkok time (UTC+7 all year — Thailand has no daylight saving).

import { APP_TZ, dayKey } from "@/config/app";

export const EVENT_STATUSES = ["INTERESTED", "REGISTERED", "ATTENDED", "SKIPPED"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
export const STATUS_LABEL: Record<EventStatus, string> = { INTERESTED: "Interested", REGISTERED: "Registered", ATTENDED: "Went", SKIPPED: "Skipped" };

/**
 * Starting suggestions for "what kind of event" — names Riftbound organisers use in Bangkok listings
 * (seen on playriftbound.com and store sign-up pages, Nov 2026). Free text: anything you type is kept
 * and offered next time.
 */
export const KIND_SUGGESTIONS = ["Nexus Night", "Pre-Rift", "Learn to Play", "Open Play"];
export const FORMAT_SUGGESTIONS = ["Constructed", "Sealed"];

export const HOME_CITY = "Bangkok";

/** Where the official events live — linked, never read by the app (Riot's terms forbid automated access). */
export const OFFICIAL_EVENTS_URL = "https://playriftbound.com";

const BKK_OFFSET_MIN = 7 * 60;

/** "2026-11-20" + "18:30" (Bangkok) → the instant. */
export function bangkokInstant(day: string, time: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - BKK_OFFSET_MIN * 60_000);
}

/** The instant → { day: "2026-11-20", time: "18:30" } in Bangkok. */
export function bangkokParts(at: Date): { day: string; time: string } {
  const local = new Date(at.getTime() + BKK_OFFSET_MIN * 60_000);
  return { day: local.toISOString().slice(0, 10), time: local.toISOString().slice(11, 16) };
}

const fmt = new Map<string, Intl.DateTimeFormat>();
function f(key: string, o: Intl.DateTimeFormatOptions) {
  let x = fmt.get(key);
  if (!x) fmt.set(key, (x = new Intl.DateTimeFormat("en-GB", { timeZone: APP_TZ, ...o })));
  return x;
}
export const weekday = (d: Date) => f("wd", { weekday: "short" }).format(d); // "Fri"
export const dayOfMonth = (d: Date) => f("dm", { day: "numeric" }).format(d); // "20"
export const monthShort = (d: Date) => f("mo", { month: "short" }).format(d); // "Nov"
export const timeOfDay = (d: Date) => f("tm", { hour: "2-digit", minute: "2-digit", hour12: false }).format(d); // "18:30"
export const longDate = (d: Date) => f("ld", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);

export interface EventLike {
  id: string;
  startsAt: Date;
  endsAt?: Date | null;
  status: string;
}

/**
 * Upcoming (not yet ended) split into "This week" (the next 7 days, today included) and "Later",
 * soonest first; past events newest first. An event counts as ended at endsAt, or 4 hours after it starts.
 */
export function groupEvents<T extends EventLike>(events: T[], now = new Date()) {
  const ended = (e: T) => (e.endsAt ?? new Date(e.startsAt.getTime() + 4 * 3600_000)) < now;
  const weekEnd = dayKey(new Date(now.getTime() + 6 * 86_400_000));
  const upcoming = events.filter((e) => !ended(e)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return {
    thisWeek: upcoming.filter((e) => dayKey(e.startsAt) <= weekEnd),
    later: upcoming.filter((e) => dayKey(e.startsAt) > weekEnd),
    past: events.filter(ended).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime()),
  };
}

/** "Today", "Tomorrow", "In 5 days" — for the next few days only. */
export function relativeDay(at: Date, now = new Date()): string | null {
  const days = Math.round((Date.parse(dayKey(at)) - Date.parse(dayKey(now))) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1 && days < 7) return `In ${days} days`;
  return null;
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

/** "2nd of 16 · 3–1–0" from whatever results were entered. */
export function resultLine(e: { placing?: number | null; players?: number | null; wins?: number | null; losses?: number | null; draws?: number | null }): string | null {
  const place = e.placing ? `${ordinal(e.placing)}${e.players ? ` of ${e.players}` : ""}` : e.players ? `${e.players} players` : null;
  const record = e.wins != null || e.losses != null || e.draws != null ? `${e.wins ?? 0}–${e.losses ?? 0}–${e.draws ?? 0}` : null;
  return [place, record].filter(Boolean).join(" · ") || null;
}

// ── Calendar file (RFC 5545) ──

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** Lines longer than 75 octets are folded with CRLF + space. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch, "utf8") > 75) {
      out.push(cur);
      cur = " " + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}

export function eventIcs(
  e: { id: string; title: string; startsAt: Date; endsAt?: Date | null; url?: string | null; notes?: string | null; kind?: string | null; updatedAt?: Date },
  venue?: { name: string; address?: string | null; area?: string | null; city?: string | null } | null,
  now = new Date(),
): string {
  const end = e.endsAt ?? new Date(e.startsAt.getTime() + 3 * 3600_000);
  const where = venue ? [venue.name, venue.address, venue.area, venue.city].filter(Boolean).join(", ") : null;
  const desc = [e.kind, e.url, e.notes].filter(Boolean).join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rift Ledger//Events//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${e.id}@rift-ledger`,
    `DTSTAMP:${icsTime(e.updatedAt ?? now)}`,
    `DTSTART:${icsTime(e.startsAt)}`,
    `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(where ? [`LOCATION:${icsText(where)}`] : []),
    ...(desc ? [`DESCRIPTION:${icsText(desc)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
