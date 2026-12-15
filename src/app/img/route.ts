import { IMAGE_WIDTHS, proxiable, upstreamUrl } from "@/lib/images";

// GET /img?u=<picture URL>&w=<width> — a card picture from Riot's or TCGplayer's servers, resized,
// served from this site. Only those hosts are fetched (it is not an open proxy). Browsers keep the
// answer for a year; the server keeps recent ones in memory.

const MAX_BYTES = 2_000_000;
const CACHE_BYTES = 64 * 1024 * 1024;
const cache = new Map<string, { body: Uint8Array; type: string }>();
let cached = 0;

function remember(key: string, v: { body: Uint8Array; type: string }) {
  cache.set(key, v);
  cached += v.body.byteLength;
  for (const [k, old] of cache) {
    if (cached <= CACHE_BYTES) break;
    cache.delete(k);
    cached -= old.body.byteLength;
  }
}

function send(v: { body: Uint8Array; type: string }) {
  return new Response(v.body as BodyInit, {
    headers: { "Content-Type": v.type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const u = proxiable(sp.get("u") ?? "");
  const w = Number(sp.get("w"));
  if (!u || !(IMAGE_WIDTHS as readonly number[]).includes(w)) return new Response("Not a card picture.", { status: 400 });
  const src = upstreamUrl(u, w);
  const hit = cache.get(src);
  if (hit) {
    cache.delete(src); // keep recently used ones last
    cache.set(src, hit);
    return send(hit);
  }
  try {
    const res = await fetch(src, { headers: { Accept: "image/webp,image/*", "User-Agent": "Niwarift/0.1" }, signal: AbortSignal.timeout(15_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return new Response("Picture not found.", { status: 404 });
    const body = new Uint8Array(await res.arrayBuffer());
    if (body.byteLength > MAX_BYTES) return new Response("Picture too large.", { status: 502 });
    const v = { body, type };
    remember(src, v);
    return send(v);
  } catch {
    return new Response("Couldn't fetch the picture.", { status: 502 });
  }
}
