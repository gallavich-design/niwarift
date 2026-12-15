"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUserId } from "@/lib/currentUser";
import { CURRENCIES, manualSource } from "@/lib/domain/enums";
import { dayKey, dayToDate } from "@/config/app";
import type { Result } from "@/lib/result";

const minor = z.number().int("Amounts must be whole minor units").min(0, "Amounts can't be negative").max(1_000_000_000, "That amount is too large");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const notInFuture = (d: string) => d <= dayKey();

function fieldErrors(e: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

function refresh() {
  revalidatePath("/cards", "layout");
  revalidatePath("/decks", "layout");
  revalidatePath("/trade", "layout");
}

async function assertVariants(variantIds: string[]) {
  const n = await db.cardVariant.count({ where: { id: { in: variantIds } } });
  if (n !== new Set(variantIds).size) throw new Error("One of the cards no longer exists — re-pick it.");
}

// ───────────────────────────── Prices ─────────────────────────────

const LocalInput = z.object({
  variantId: z.string().min(1),
  price: minor.min(1, "Enter a price"),
  whereSeen: z.string().trim().min(1, "Where did you see it?").max(120),
  seenOn: day.refine(notInFuture, "That date is in the future"),
  note: z.string().trim().max(500).optional(),
});
export type LocalPayload = z.input<typeof LocalInput>;

export async function reportLocalPrice(payload: LocalPayload): Promise<Result> {
  const parsed = LocalInput.safeParse(payload);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const userId = await requireUserId();
  const p = parsed.data;
  await assertVariants([p.variantId]);
  await db.localPriceReport.create({
    data: { userId, variantId: p.variantId, price: p.price, currency: "THB", whereSeen: p.whereSeen, seenOn: dayToDate(p.seenOn), note: p.note || null },
  });
  refresh();
  return { ok: true, data: undefined, message: "Local price saved." };
}

const ManualInput = z.object({
  variantId: z.string().min(1),
  price: minor.min(1, "Enter a price"),
  currency: z.enum(CURRENCIES),
  note: z.string().trim().max(500).optional(),
});
export type ManualPayload = z.input<typeof ManualInput>;

export async function setManualPrice(payload: ManualPayload): Promise<Result> {
  const parsed = ManualInput.safeParse(payload);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const userId = await requireUserId();
  const m = parsed.data;
  await assertVariants([m.variantId]);
  const today = dayKey();
  await db.$transaction([
    db.manualPrice.upsert({
      where: { userId_variantId: { userId, variantId: m.variantId } },
      update: { price: m.price, currency: m.currency, note: m.note || null },
      create: { userId, variantId: m.variantId, price: m.price, currency: m.currency, note: m.note || null },
    }),
    // keep a dated history so the override charts like any other source
    db.priceSnapshot.upsert({
      where: { variantId_source_day: { variantId: m.variantId, source: manualSource(userId), day: today } },
      update: { market: m.price, currency: m.currency, capturedAt: new Date() },
      create: { variantId: m.variantId, source: manualSource(userId), day: today, market: m.price, currency: m.currency },
    }),
  ]);
  refresh();
  return { ok: true, data: undefined, message: "Manual price set — it overrides every source for this printing." };
}

export async function clearManualPrice(variantId: string): Promise<Result> {
  const userId = await requireUserId();
  await db.manualPrice.deleteMany({ where: { userId, variantId } });
  refresh();
  return { ok: true, data: undefined, message: "Manual price removed." };
}
