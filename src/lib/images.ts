// Card pictures are served through the site's own /img route instead of straight from Riot's and
// TCGplayer's servers. Riot's originals are full-size PNGs (~750 KB each) on a domain (rgpub.io) that
// some content blockers and DNS filters block as Riot tracking; through /img the phone only talks to
// this site, and gets a WebP sized for where the picture is shown (tens of KB).

export const IMAGE_HOSTS = ["cmsassets.rgpub.io", "tcgplayer-cdn.tcgplayer.com"];
export const IMAGE_WIDTHS = [160, 320, 480, 744] as const;

export function snapWidth(w: number): number {
  return IMAGE_WIDTHS.find((x) => x >= w) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
}

export function proxiable(url: string): URL | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && IMAGE_HOSTS.includes(u.hostname) ? u : null;
  } catch {
    return null;
  }
}

/** The /img address for a card picture at about `width` CSS pixels wide (sized for 2× screens). */
export function cardImg(url: string, width?: number): string;
export function cardImg(url: string | null | undefined, width?: number): string | null;
export function cardImg(url: string | null | undefined, width = 160): string | null {
  if (!url) return null;
  if (url.startsWith("/") || url.startsWith("data:") || !proxiable(url)) return url;
  return `/img?w=${snapWidth(width * 2)}&u=${encodeURIComponent(url)}`;
}

/** The upstream address to fetch for a picture at a given pixel width. */
export function upstreamUrl(u: URL, width: number): string {
  if (u.hostname === "cmsassets.rgpub.io") {
    // Riot's CDN (Sanity) resizes and re-encodes on request.
    const v = new URL(u);
    v.searchParams.set("w", String(width));
    v.searchParams.set("fm", "webp");
    v.searchParams.set("q", "80");
    return v.toString();
  }
  // TCGplayer serves fixed sizes (200 and 400 wide): the small one for thumbnails, else the large one.
  return u.toString().replace(/_(200|400)w\.jpg$/, width <= 200 ? "_200w.jpg" : "_400w.jpg");
}
