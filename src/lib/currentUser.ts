// Who is signed in. Pages and actions call these. The only write is a once-an-hour "last seen" stamp.

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { SESSION_COOKIE, sessionSecret, verifySession } from "./auth/session";

export interface CurrentUser {
  id: string;
  email: string | null;
  name: string | null;
  isAdmin: boolean;
}

const SEEN_EVERY_MS = 60 * 60 * 1000;

/** The signed-in user for this request, or null (once per request). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const secret = sessionSecret();
  if (!secret) return null;
  let value: string | undefined;
  try {
    value = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch {
    return null; // outside a request (scripts, tests)
  }
  const s = await verifySession(value, secret);
  if (!s) return null;
  const u = await db.user.findUnique({ where: { id: s.userId }, select: { id: true, email: true, name: true, isAdmin: true, sessionVersion: true, passwordHash: true, lastSeenAt: true } });
  if (!u || !u.passwordHash || u.sessionVersion !== s.version) return null;
  if (!u.lastSeenAt || Date.now() - u.lastSeenAt.getTime() > SEEN_EVERY_MS) {
    db.user.update({ where: { id: u.id }, data: { lastSeenAt: new Date() } }).catch(() => {}); // best effort, not awaited
  }
  return { id: u.id, email: u.email, name: u.name, isAdmin: u.isAdmin };
});

export async function getCurrentUserId(): Promise<string | null> {
  return (await getCurrentUser())?.id ?? null;
}

/** For pages that need an account: sends visitors to the login page, then back here. */
export async function requireUser(here: string): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (u) return u;
  redirect(`/login?next=${encodeURIComponent(here)}`);
}

/** For server actions and API routes: the user's id, or an error the caller shows. */
export class SignInRequired extends Error {
  constructor() {
    super("Log in to do that.");
  }
}

export async function requireUserId(): Promise<string> {
  const id = await getCurrentUserId();
  if (!id) throw new SignInRequired();
  return id;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u?.isAdmin) throw new Error("Only the admin can do that.");
  return u;
}
