// Not a server action (never "use server"): only server code may decide whom to sign in.
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE, createSession, legacyPassword, sessionSecret } from "./session";

/** Signs this browser in as the user. */
export async function startSession(user: { id: string; sessionVersion: number }) {
  const secret = sessionSecret();
  if (!secret) throw new Error("Sign-in isn't set up: AUTH_SECRET is empty.");
  const s = await createSession(user.id, user.sessionVersion, secret);
  const proto = (await headers()).get("x-forwarded-proto") ?? "http";
  (await cookies()).set(SESSION_COOKIE, s.value, { httpOnly: true, sameSite: "lax", secure: proto === "https", path: "/", expires: s.expires });
  const now = new Date();
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: now, lastSeenAt: now } });
}

/** The account of the original single-owner install, while nobody has claimed it. */
export async function unclaimedOwner() {
  if (!legacyPassword()) return null;
  return db.user.findFirst({ where: { email: "owner@local", passwordHash: null }, select: { id: true } });
}
