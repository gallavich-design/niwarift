"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { SESSION_COOKIE, safeNext, sessionSecret } from "@/lib/auth/session";
import { startSession } from "@/lib/auth/startSession";
import { MIN_PASSWORD, dummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { getCurrentUser } from "@/lib/currentUser";

export interface AuthState {
  error: string | null;
  fieldErrors?: Record<string, string>;
  /** What was typed (never passwords), so the form can show it again after an error. */
  values?: { email?: string; name?: string };
}

// Slows down password guessing: each failure from an address or for an email adds a second, up to
// 10 s (cleared on success). In memory, per server.
const failures = new Map<string, number>();
const MAX_KEYS = 5000;

async function clientIp() {
  const h = await headers();
  return (h.get("fly-client-ip") ?? h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}

async function slowDown(keys: string[]) {
  const n = Math.max(0, ...keys.map((k) => failures.get(k) ?? 0));
  if (n) await new Promise((r) => setTimeout(r, Math.min(n, 10) * 1000));
}

function fail(keys: string[]) {
  for (const k of keys) failures.set(k, (failures.get(k) ?? 0) + 1);
  if (failures.size > MAX_KEYS) failures.delete(failures.keys().next().value!);
}

const Email = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, "That email is too long.")
  .email("Enter a valid email address.")
  .refine((e) => !e.endsWith("@local"), "Enter a valid email address.");

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  if (!sessionSecret()) return { error: "Sign-in isn't set up on this server (AUTH_SECRET is empty)." };
  const email = Email.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  const ip = await clientIp();
  const keys = [`ip:${ip}`, `email:${email.success ? email.data : ""}`];
  await slowDown(keys);
  const user = email.success ? await db.user.findUnique({ where: { email: email.data }, select: { id: true, passwordHash: true, sessionVersion: true } }) : null;
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !user.passwordHash || !ok) {
    fail(keys);
    return { error: "That email and password don't match an account.", values: { email: String(form.get("email") ?? "") } };
  }
  for (const k of keys) failures.delete(k);
  await startSession(user);
  revalidatePath("/", "layout");
  redirect(safeNext(String(form.get("next") ?? "")));
}

const Register = z.object({
  name: z.string().trim().max(60, "Keep it under 60 characters.").optional(),
  email: Email,
  password: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`).max(200, "That password is too long."),
});

export async function register(_prev: AuthState, form: FormData): Promise<AuthState> {
  const values = { email: String(form.get("email") ?? ""), name: String(form.get("name") ?? "") };
  if (!sessionSecret()) return { error: "Sign-up isn't set up on this server (AUTH_SECRET is empty)." };
  const p = Register.safeParse({ name: form.get("name") || undefined, email: form.get("email"), password: form.get("password") });
  if (!p.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of p.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: null, fieldErrors, values };
  }
  if (String(form.get("confirm") ?? "") !== p.data.password) return { error: null, fieldErrors: { confirm: "The passwords don't match." }, values };
  const ip = await clientIp();
  await slowDown([`ip:${ip}`]);
  if (await db.user.findUnique({ where: { email: p.data.email }, select: { id: true } })) {
    fail([`ip:${ip}`]);
    return { error: null, fieldErrors: { email: "There's already an account with that email. Log in instead." }, values };
  }
  const user = await db.user.create({
    data: { email: p.data.email, name: p.data.name || null, passwordHash: await hashPassword(p.data.password), settings: { create: {} } },
    select: { id: true, sessionVersion: true },
  });
  await startSession(user);
  revalidatePath("/", "layout");
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

/** Signs the account out on every device (including this one). */
export async function signOutEverywhere() {
  const u = await getCurrentUser();
  if (u) await db.user.update({ where: { id: u.id }, data: { sessionVersion: { increment: 1 } } });
  (await cookies()).delete(SESSION_COOKIE);
  revalidatePath("/", "layout");
  redirect("/login");
}
