// Before the browser tests: create the test account (admin, like the site owner) and save a signed-in
// cookie, so specs that use decks, trade lists or settings start logged in. auth.spec.ts starts logged out.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { hashPassword } from "../src/lib/auth/password";
import { createSession, SESSION_COOKIE } from "../src/lib/auth/session";
import { db, E2E_AUTH_SECRET, E2E_USER } from "./helpers";

export const STORAGE_STATE = path.resolve(__dirname, ".auth/user.json");

export default async function globalSetup() {
  const user = await db.user.upsert({
    where: { email: E2E_USER.email },
    update: {},
    create: { email: E2E_USER.email, name: E2E_USER.name, passwordHash: await hashPassword(E2E_USER.password), isAdmin: true, settings: { create: {} } },
  });
  const { value, expires } = await createSession(user.id, user.sessionVersion, E2E_AUTH_SECRET);
  mkdirSync(path.dirname(STORAGE_STATE), { recursive: true });
  const cookie = { name: SESSION_COOKIE, value, domain: "localhost", path: "/", expires: Math.floor(expires.getTime() / 1000), httpOnly: true, secure: false, sameSite: "Lax" as const };
  writeFileSync(STORAGE_STATE, JSON.stringify({ cookies: [cookie], origins: [] }));
  await db.$disconnect();
}
