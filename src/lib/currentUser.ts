// v1 runs single-user. Every user-owned row still carries a userId so Auth.js can slot in later
// (tracked in NEXT.md). Until then, every request acts as the local owner.

import { db } from "./db";

const LOCAL_EMAIL = "owner@local";

// Read first; create only on the very first request. Page loads must not write: on SQLite a write
// waits for any running save and can time out.
let ownerIdCache: string | null = null;
async function getOwnerId(): Promise<string> {
  if (ownerIdCache) return ownerIdCache;
  const found = await db.user.findUnique({ where: { email: LOCAL_EMAIL }, select: { id: true } });
  const user =
    found ??
    (await db.user.upsert({
      where: { email: LOCAL_EMAIL },
      update: {},
      create: { email: LOCAL_EMAIL, name: "Owner", settings: { create: {} } },
      select: { id: true },
    }));
  ownerIdCache = user.id;
  return user.id;
}

export function getCurrentUserId(): Promise<string> {
  return getOwnerId();
}
