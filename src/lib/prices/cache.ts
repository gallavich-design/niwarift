// A small in-memory cache for market numbers that only change when prices or cards are synced.
// The sync jobs call bumpPriceData(); entries also expire after a while, as a safety net for
// writes made by another process (e.g. the first-boot sync).

const TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 200;

type Store = { version: number; entries: Map<string, { at: number; version: number; value: Promise<unknown> }> };
// On globalThis so pages, route handlers and server actions share one cache.
const g = globalThis as typeof globalThis & { __niwariftPriceCache?: Store };
const store: Store = (g.__niwariftPriceCache ??= { version: 0, entries: new Map() });

/** Call after prices, exchange rates or the card catalogue change. */
export function bumpPriceData(): void {
  store.version++;
  store.entries.clear();
}

/** The cached value for key, or compute(), shared by concurrent callers. */
export function cached<T>(key: string, compute: () => Promise<T>, ttl = TTL_MS): Promise<T> {
  const hit = store.entries.get(key);
  if (hit && hit.version === store.version && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
  const value = compute();
  store.entries.set(key, { at: Date.now(), version: store.version, value });
  value.catch(() => store.entries.delete(key)); // never keep a failure
  if (store.entries.size > MAX_ENTRIES) store.entries.delete(store.entries.keys().next().value!);
  return value;
}
