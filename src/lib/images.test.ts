import { describe, expect, it } from "vitest";
import { cardImg, proxiable, snapWidth, upstreamUrl } from "./images";

const RIOT = "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/abc-744x1039.png?accountingTag=RB";
const TCG = "https://tcgplayer-cdn.tcgplayer.com/product/721337_400w.jpg";

describe("cardImg", () => {
  it("routes Riot and TCGplayer pictures through /img at twice the shown width", () => {
    expect(cardImg(RIOT, 160)).toBe(`/img?w=320&u=${encodeURIComponent(RIOT)}`);
    expect(cardImg(TCG, 40)).toBe(`/img?w=160&u=${encodeURIComponent(TCG)}`);
    expect(cardImg(RIOT, 372)).toContain("w=744");
  });
  it("leaves everything else alone", () => {
    expect(cardImg(null)).toBeNull();
    expect(cardImg("/logo.png")).toBe("/logo.png");
    expect(cardImg("https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(cardImg("http://cmsassets.rgpub.io/a.png")).toBe("http://cmsassets.rgpub.io/a.png");
  });
});

describe("proxy rules", () => {
  it("only accepts the two picture hosts over https", () => {
    expect(proxiable(RIOT)?.hostname).toBe("cmsassets.rgpub.io");
    expect(proxiable("https://evil.example/x.png")).toBeNull();
    expect(proxiable("https://cmsassets.rgpub.io.evil.example/x.png")).toBeNull();
    expect(proxiable("not a url")).toBeNull();
  });
  it("snaps widths to the sizes it serves", () => {
    expect([1, 160, 161, 500, 2000].map(snapWidth)).toEqual([160, 160, 320, 744, 744]);
  });
  it("asks Riot's CDN for a resized WebP and TCGplayer for the right fixed size", () => {
    const r = new URL(upstreamUrl(new URL(RIOT), 320));
    expect(Object.fromEntries(r.searchParams)).toEqual({ accountingTag: "RB", w: "320", fm: "webp", q: "80" });
    expect(upstreamUrl(new URL(TCG), 160)).toMatch(/_200w\.jpg$/);
    expect(upstreamUrl(new URL(TCG), 320)).toMatch(/_400w\.jpg$/);
    expect(upstreamUrl(new URL(TCG), 744)).toMatch(/_400w\.jpg$/);
  });
});
