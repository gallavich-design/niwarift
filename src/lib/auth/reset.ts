// One-time password-reset links. The token goes in the link; only its SHA-256 is stored.
// Not a server action file: only server code may create or use tokens.

import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

export const EMAIL_RESET_MINUTES = 60;
export const ADMIN_RESET_HOURS = 24;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Makes a new reset link for the user and cancels their older unused ones. Returns the token. */
export async function createResetToken(userId: string, validMs: number, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.passwordReset.deleteMany({ where: { userId, usedAt: null } }),
    db.passwordReset.create({ data: { userId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + validMs) } }),
  ]);
  return token;
}

/** The unused, unexpired reset for this token, or null. */
export async function findReset(token: string | undefined, now = new Date()) {
  if (!token || token.length > 100) return null;
  const r = await db.passwordReset.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { select: { id: true, email: true, sessionVersion: true } } } });
  if (!r || r.usedAt || r.expiresAt <= now) return null;
  return r;
}

/**
 * The site's public address for links in emails. Never taken from the request's Host header, which a
 * visitor controls: APP_URL if set, else the Fly app's own address, else localhost in development.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const u = env.APP_URL?.trim();
  if (u) return u.replace(/\/+$/, "");
  if (env.FLY_APP_NAME) return `https://${env.FLY_APP_NAME}.fly.dev`;
  return `http://localhost:${env.PORT ?? 3000}`;
}

export function resetLink(token: string): string {
  return `${siteUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}
