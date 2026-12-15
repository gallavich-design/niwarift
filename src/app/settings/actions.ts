"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { DEMO_COOKIE, getCurrentUserId } from "@/lib/currentUser";
import { CONDITIONS, CURRENCIES } from "@/lib/domain/enums";
import { runPriceJob } from "@/lib/prices/job";
import { syncRiotErrata } from "@/lib/rulings/riotErrata";
import { syncCatalog } from "@/lib/catalog/sync";
import { catalogProvider } from "@/lib/providers/catalog";

export interface ActionState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
}

export async function runCatalogSync(): Promise<ActionState> {
  try {
    const r = await syncCatalog(db, catalogProvider());
    const errata = await syncRiotErrata(db).catch(() => null);
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `Synced ${r.sets} sets, ${r.cards.toLocaleString("en-US")} cards and ${r.variants.toLocaleString("en-US")} printings.${errata ? ` ${errata.recorded} new official errata.` : " Couldn't reach Riot's news for errata this time."}`,
    };
  } catch (e) {
    return { ok: false, message: `Sync failed: ${(e as Error).message}` };
  }
}

// ───────────────────────────── Money settings ─────────────────────────────

const MoneyInput = z.object({
  displayCurrency: z.enum(CURRENCIES),
  defaultValuationSource: z.enum(["TCGPLAYER", "LOCAL", "CARDMARKET", "DEMO"]),
  fxTHB: z.string().trim(),
  fxEUR: z.string().trim(),
  multipliers: z.record(z.enum(CONDITIONS), z.number().int().min(0, "0–100").max(100, "0–100")),
});
export type MoneyPayload = z.input<typeof MoneyInput>;

/** "33.75" → 33_750_000. Empty → null (use the daily rate). */
function parseRate(s: string): number | null | "invalid" {
  if (!s) return null;
  if (!/^\d{1,6}(\.\d{1,6})?$/.test(s)) return "invalid";
  const [w, f = ""] = s.split(".");
  const v = Number(w) * 1_000_000 + Number((f + "000000").slice(0, 6));
  return v > 0 ? v : "invalid";
}

export async function saveMoneySettings(payload: MoneyPayload): Promise<ActionState> {
  const parsed = MoneyInput.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { ok: false, message: "Check the highlighted fields.", fieldErrors };
  }
  const m = parsed.data;
  const fxOverrides: Record<string, number> = {};
  const fieldErrors: Record<string, string> = {};
  for (const [q, raw] of [["THB", m.fxTHB], ["EUR", m.fxEUR]] as const) {
    const r = parseRate(raw);
    if (r === "invalid") fieldErrors[`fx${q}`] = "Enter a rate like 33.75";
    else if (r != null) fxOverrides[q] = r;
  }
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Check the highlighted fields.", fieldErrors };
  const userId = await getCurrentUserId();
  await db.settings.upsert({
    where: { userId },
    update: { displayCurrency: m.displayCurrency, defaultValuationSource: m.defaultValuationSource, fxOverrides: JSON.stringify(fxOverrides), conditionMultipliers: JSON.stringify(m.multipliers) },
    create: { userId, displayCurrency: m.displayCurrency, defaultValuationSource: m.defaultValuationSource, fxOverrides: JSON.stringify(fxOverrides), conditionMultipliers: JSON.stringify(m.multipliers) },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function runPriceSync(): Promise<ActionState> {
  try {
    const r = await runPriceJob(db);
    revalidatePath("/", "layout");
    return { ok: true, message: `Prices for ${r.day}: ${r.snapshots.toLocaleString("en-US")} printings priced.${r.warnings.length ? " " + r.warnings.join(" ") : ""}` };
  } catch (e) {
    return { ok: false, message: `Price update failed: ${(e as Error).message}` };
  }
}

// ───────────────────────────── Demo mode ─────────────────────────────
// Demo data is no longer built; this only leaves demo mode if a browser still has the cookie.

export async function exitDemo(): Promise<void> {
  (await cookies()).delete(DEMO_COOKIE);
  revalidatePath("/", "layout");
}
