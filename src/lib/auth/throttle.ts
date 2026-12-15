// Slows down password guessing and form abuse: each failure from an address or for an email adds a
// second, up to 10 s (cleared on success). In memory, per server.

import { headers } from "next/headers";

const failures = new Map<string, number>();
const MAX_KEYS = 5000;

export async function clientIp() {
  const h = await headers();
  return (h.get("fly-client-ip") ?? h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}

export async function slowDown(keys: string[]) {
  const n = Math.max(0, ...keys.map((k) => failures.get(k) ?? 0));
  if (n) await new Promise((r) => setTimeout(r, Math.min(n, 10) * 1000));
}

export function fail(keys: string[]) {
  for (const k of keys) failures.set(k, (failures.get(k) ?? 0) + 1);
  if (failures.size > MAX_KEYS) failures.delete(failures.keys().next().value!);
}

export function clear(keys: string[]) {
  for (const k of keys) failures.delete(k);
}
