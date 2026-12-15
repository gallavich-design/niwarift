"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/currentUser";
import { ADMIN_RESET_HOURS, createResetToken, resetLink } from "@/lib/auth/reset";

export interface AdminResult {
  ok: boolean;
  message: string;
  link?: string;
}

async function target(id: string) {
  const me = await requireAdmin();
  const u = await db.user.findUnique({ where: { id }, select: { id: true, email: true, isAdmin: true, passwordHash: true } });
  if (!u || !u.passwordHash) return { me, u: null };
  return { me, u };
}

/** Deletes an account and everything it saved (decks, trade lists, prices, settings). */
export async function deleteUser(id: string): Promise<AdminResult> {
  const { me, u } = await target(id);
  if (!u) return { ok: false, message: "That account no longer exists." };
  if (u.id === me.id) return { ok: false, message: "You can't delete your own account here." };
  if (u.isAdmin) return { ok: false, message: "Admin accounts can't be deleted." };
  await db.user.delete({ where: { id: u.id } }); // cascades to the account's decks, lists, prices and settings
  revalidatePath("/admin/users");
  return { ok: true, message: `Deleted ${u.email}.` };
}

/** A one-time link the admin can send to someone who forgot their password. */
export async function createResetLinkFor(id: string): Promise<AdminResult> {
  const { u } = await target(id);
  if (!u) return { ok: false, message: "That account no longer exists." };
  const token = await createResetToken(u.id, ADMIN_RESET_HOURS * 3_600_000);
  return { ok: true, message: `Send this link to ${u.email}. It works once, for ${ADMIN_RESET_HOURS} hours.`, link: resetLink(token) };
}
