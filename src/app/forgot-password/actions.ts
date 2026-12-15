"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { MIN_PASSWORD, hashPassword } from "@/lib/auth/password";
import { EMAIL_RESET_MINUTES, createResetToken, findReset, resetLink } from "@/lib/auth/reset";
import { startSession } from "@/lib/auth/startSession";
import { clientIp, fail, slowDown } from "@/lib/auth/throttle";
import { mailConfigured, sendMail } from "@/lib/mail";

export interface ResetState {
  ok: boolean;
  message: string | null;
  email?: string;
}

const Email = z.string().trim().toLowerCase().max(200).email();

/**
 * Emails a reset link if the address has an account. The answer is the same either way, so the form
 * can't be used to find out who has an account.
 */
export async function requestPasswordReset(_prev: ResetState, form: FormData): Promise<ResetState> {
  const raw = String(form.get("email") ?? "");
  const email = Email.safeParse(raw);
  if (!email.success) return { ok: false, message: "Enter a valid email address.", email: raw };
  if (!mailConfigured()) return { ok: false, message: "Password reset by email isn't set up on this site yet. Ask the site admin for a reset link.", email: raw };
  const keys = [`reset-ip:${await clientIp()}`, `reset-email:${email.data}`];
  await slowDown(keys);
  fail(keys); // every request counts, so the form can't be used to flood an inbox
  const user = await db.user.findUnique({ where: { email: email.data }, select: { id: true, passwordHash: true } });
  if (user?.passwordHash) {
    const token = await createResetToken(user.id, EMAIL_RESET_MINUTES * 60_000);
    try {
      await sendMail(
        email.data,
        "Reset your Niwarift password",
        `Someone asked to reset the password for this Niwarift account.\n\nTo choose a new password, open this link within ${EMAIL_RESET_MINUTES} minutes:\n${resetLink(token)}\n\nIf it wasn't you, ignore this email: your password stays the same.\n`,
      );
    } catch (e) {
      console.error("[reset] email failed:", e instanceof Error ? e.message : e);
      return { ok: false, message: "The email couldn't be sent. Try again in a few minutes, or ask the site admin for a reset link.", email: raw };
    }
  }
  return { ok: true, message: `If ${email.data} has an account, a reset link is on its way. Check your inbox (and spam folder). The link works for ${EMAIL_RESET_MINUTES} minutes.` };
}

export async function resetPassword(_prev: ResetState, form: FormData): Promise<ResetState> {
  const reset = await findReset(String(form.get("token") ?? ""));
  if (!reset) return { ok: false, message: "This reset link has expired or was already used. Ask for a new one." };
  const password = String(form.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return { ok: false, message: `Use at least ${MIN_PASSWORD} characters.` };
  if (password.length > 200) return { ok: false, message: "That password is too long." };
  if (String(form.get("confirm") ?? "") !== password) return { ok: false, message: "The passwords don't match." };
  const passwordHash = await hashPassword(password);
  const user = await db.$transaction(async (tx) => {
    const used = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) return null;
    // Logs the account out everywhere else, and cancels any other links.
    await tx.passwordReset.deleteMany({ where: { userId: reset.userId, usedAt: null } });
    return tx.user.update({ where: { id: reset.userId }, data: { passwordHash, sessionVersion: { increment: 1 } }, select: { id: true, sessionVersion: true } });
  });
  if (!user) return { ok: false, message: "This reset link has expired or was already used. Ask for a new one." };
  await startSession(user);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
