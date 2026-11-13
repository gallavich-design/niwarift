"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { parseMoneyInput } from "@/lib/money/money";
import { CURRENCIES } from "@/lib/domain/enums";
import { bangkokInstant, EVENT_STATUSES, HOME_CITY } from "@/lib/events/events";
import type { Result } from "@/app/collection/actions";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time");
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const url = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Paste a full link starting with https://");
const count = (label: string) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === "" || v === null) return null;
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 10_000) {
        ctx.addIssue({ code: "custom", message: `${label} must be a whole number` });
        return z.NEVER;
      }
      return n;
    });

const VenueFields = z.object({
  name: z.string().trim().min(1, "Name the venue").max(80),
  city: z.string().trim().max(60).optional().transform((v) => v || HOME_CITY),
  area: opt(60),
  address: opt(200),
  mapUrl: url,
  website: url,
  notes: opt(500),
});

const EventInput = z
  .object({
    id: z.string().optional(),
    title: z.string().trim().min(1, "Give the event a name").max(120),
    kind: opt(60),
    gameFormat: opt(60),
    day,
    time,
    endTime: z
      .string()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Pick an end time"),
    venue: z.union([z.object({ id: z.string().min(1) }), z.object({ new: VenueFields }), z.object({ none: z.literal(true) })]),
    entryFee: z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (!v || !v.trim()) return null;
        const n = parseMoneyInput(v);
        if (n == null || n < 0) {
          ctx.addIssue({ code: "custom", message: "Enter the fee as a number, e.g. 150" });
          return z.NEVER;
        }
        return n;
      }),
    currency: z.enum(CURRENCIES).default("THB"),
    url,
    status: z.enum(EVENT_STATUSES),
    deckId: z
      .string()
      .optional()
      .transform((v) => v || null),
    placing: count("Placing"),
    players: count("Players"),
    wins: count("Wins"),
    losses: count("Losses"),
    draws: count("Draws"),
    notes: opt(2000),
  })
  .refine((e) => !e.placing || !e.players || e.placing <= e.players, { message: "Placing can't be lower than the number of players", path: ["placing"] });
export type EventPayload = z.input<typeof EventInput>;

function fieldErrors(e: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

function refresh(id?: string) {
  revalidatePath("/events");
  if (id) revalidatePath(`/events/${id}/edit`);
  revalidatePath("/dashboard");
}

/** Creates or updates an event; a new venue typed into the form is created (or reused by name). */
export async function saveEvent(payload: EventPayload): Promise<Result<{ id: string }>> {
  const parsed = EventInput.safeParse(payload);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, fieldErrors: fieldErrors(parsed.error) };
  const e = parsed.data;
  const userId = await getCurrentUserId();
  if (e.id && !(await db.event.findFirst({ where: { id: e.id, userId } }))) return { ok: false, message: "That event no longer exists." };
  if (e.deckId && !(await db.deck.findFirst({ where: { id: e.deckId, userId } }))) return { ok: false, message: "That deck no longer exists — pick another." };

  if ("id" in e.venue && !(await db.venue.findFirst({ where: { id: e.venue.id, userId } }))) return { ok: false, message: "That venue no longer exists — pick another." };

  const startsAt = bangkokInstant(e.day, e.time);
  let endsAt = e.endTime ? bangkokInstant(e.day, e.endTime) : null;
  if (endsAt && endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000); // ends after midnight

  const id = await db.$transaction(async (tx) => {
    let venueId: string | null = null;
    if ("id" in e.venue) venueId = e.venue.id;
    else if ("new" in e.venue) {
      const v = e.venue.new;
      venueId = (await tx.venue.upsert({ where: { userId_name: { userId, name: v.name } }, update: {}, create: { ...v, userId } })).id;
    }
    const data = {
      title: e.title,
      kind: e.kind,
      gameFormat: e.gameFormat,
      startsAt,
      endsAt,
      venueId,
      entryFee: e.entryFee,
      currency: e.currency,
      url: e.url,
      status: e.status,
      deckId: e.deckId,
      placing: e.placing,
      players: e.players,
      wins: e.wins,
      losses: e.losses,
      draws: e.draws,
      notes: e.notes,
    };
    if (e.id) return (await tx.event.update({ where: { id: e.id }, data })).id;
    return (await tx.event.create({ data: { ...data, userId } })).id;
  });
  refresh(id);
  return { ok: true, data: { id }, message: e.id ? "Event saved." : "Event added." };
}

export async function setEventStatus(id: string, status: string): Promise<Result> {
  const s = z.enum(EVENT_STATUSES).safeParse(status);
  if (!s.success) return { ok: false, message: "Unknown status." };
  const userId = await getCurrentUserId();
  const r = await db.event.updateMany({ where: { id, userId }, data: { status: s.data } });
  if (!r.count) return { ok: false, message: "That event no longer exists." };
  refresh(id);
  return { ok: true, data: undefined };
}

export async function deleteEvent(id: string): Promise<Result> {
  const userId = await getCurrentUserId();
  const r = await db.event.deleteMany({ where: { id, userId } });
  if (!r.count) return { ok: false, message: "That event no longer exists." };
  refresh();
  return { ok: true, data: undefined, message: "Event deleted." };
}

const VenueInput = VenueFields.extend({ id: z.string().min(1) });
export type VenuePayload = z.input<typeof VenueInput>;

export async function saveVenue(payload: VenuePayload): Promise<Result> {
  const parsed = VenueInput.safeParse(payload);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, fieldErrors: fieldErrors(parsed.error) };
  const { id, ...v } = parsed.data;
  const userId = await getCurrentUserId();
  if (!(await db.venue.findFirst({ where: { id, userId } }))) return { ok: false, message: "That venue no longer exists." };
  const clash = await db.venue.findFirst({ where: { userId, name: v.name, NOT: { id } } });
  if (clash) return { ok: false, message: `You already have a venue called “${v.name}”.`, fieldErrors: { name: "Name already used" } };
  await db.venue.update({ where: { id }, data: v });
  refresh();
  return { ok: true, data: undefined, message: "Venue saved." };
}

/** Deletes a venue; its events stay, without a venue. */
export async function deleteVenue(id: string): Promise<Result> {
  const userId = await getCurrentUserId();
  const r = await db.venue.deleteMany({ where: { id, userId } });
  if (!r.count) return { ok: false, message: "That venue no longer exists." };
  refresh();
  return { ok: true, data: undefined, message: "Venue deleted — its events are kept." };
}
