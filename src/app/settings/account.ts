"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/currentUser";
import { legacyPassword, safeEqual } from "@/lib/auth/session";
import { MIN_PASSWORD, hashPassword, verifyPassword } from "@/lib/auth/password";
import { startSession, unclaimedOwner } from "@/lib/auth/startSession";

export interface FormState {
  ok: boolean;
  message: string | null;
}

/**
 * Moves the original install's decks, trade lists, prices and settings to the signed-in account,
 * after checking the old site password (APP_PASSWORD). The claiming account becomes the admin.
 *
 * Done by giving the old account this user's email and password, moving anything the new account
 * already made across, and deleting the new account — so every existing row keeps its owner id.
 */
export async function claimExistingData(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await getCurrentUser();
  if (!me) return { ok: false, message: "Log in first." };
  const legacy = legacyPassword();
  const owner = await unclaimedOwner();
  if (!legacy || !owner) return { ok: false, message: "There's no unclaimed data on this server." };
  await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
  if (!safeEqual(String(form.get("password") ?? ""), legacy)) return { ok: false, message: "That isn't the old site password." };
  if (owner.id === me.id) return { ok: false, message: "This account already has the data." };

  const mine = await db.user.findUniqueOrThrow({ where: { id: me.id }, select: { email: true, name: true, passwordHash: true } });
  const updated = await db.$transaction(async (tx) => {
    // Anything the new account already made moves to the old one (duplicates in lists are dropped).
    await tx.deck.updateMany({ where: { userId: me.id }, data: { userId: owner.id } });
    await tx.matchResult.updateMany({ where: { userId: me.id }, data: { userId: owner.id } });
    await tx.localPriceReport.updateMany({ where: { userId: me.id }, data: { userId: owner.id } });
    for (const t of await tx.tradeListItem.findMany({ where: { userId: me.id } })) {
      const clash = await tx.tradeListItem.findUnique({ where: { userId_kind_variantId: { userId: owner.id, kind: t.kind, variantId: t.variantId } } });
      if (!clash) await tx.tradeListItem.update({ where: { id: t.id }, data: { userId: owner.id } });
    }
    for (const m of await tx.manualPrice.findMany({ where: { userId: me.id } })) {
      const clash = await tx.manualPrice.findUnique({ where: { userId_variantId: { userId: owner.id, variantId: m.variantId } } });
      if (!clash) await tx.manualPrice.update({ where: { id: m.id }, data: { userId: owner.id } });
    }
    await tx.user.delete({ where: { id: me.id } }); // cascades to whatever is left (its settings, duplicates)
    await tx.settings.upsert({ where: { userId: owner.id }, update: {}, create: { userId: owner.id } });
    return tx.user.update({
      where: { id: owner.id },
      data: { email: mine.email, name: mine.name, passwordHash: mine.passwordHash, isAdmin: true, sessionVersion: { increment: 1 } },
      select: { id: true, sessionVersion: true },
    });
  });
  await startSession(updated);
  revalidatePath("/", "layout");
  redirect("/settings?claimed=1");
}

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await getCurrentUser();
  if (!me) return { ok: false, message: "Log in first." };
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < MIN_PASSWORD) return { ok: false, message: `Use at least ${MIN_PASSWORD} characters.` };
  if (next.length > 200) return { ok: false, message: "That password is too long." };
  if (next !== String(form.get("confirm") ?? "")) return { ok: false, message: "The new passwords don't match." };
  const u = await db.user.findUniqueOrThrow({ where: { id: me.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(current, u.passwordHash))) {
    await new Promise((r) => setTimeout(r, 1000));
    return { ok: false, message: "Your current password isn't right." };
  }
  // A new password signs out every other device; this one gets a fresh session.
  const updated = await db.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(next), sessionVersion: { increment: 1 } }, select: { id: true, sessionVersion: true } });
  await startSession(updated);
  return { ok: true, message: "Password changed. Other devices have been signed out." };
}
