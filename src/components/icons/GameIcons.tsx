// Domain and rarity icons (public/icons). Colorless uses the Rune icon in grey.
/* eslint-disable @next/next/no-img-element -- tiny static icons, no optimisation needed */

const DOMAIN_FILES: Record<string, string> = {
  Fury: "fury",
  Calm: "calm",
  Mind: "mind",
  Body: "body",
  Chaos: "chaos",
  Order: "order",
  Colorless: "colorless",
};
const RARITY_FILES: Record<string, string> = { Common: "common", Uncommon: "uncommon", Rare: "rare", Epic: "epic", Showcase: "showcase" };

export function DomainIcon({ domain, size = 16, className }: { domain: string; size?: number; className?: string }) {
  const file = DOMAIN_FILES[domain];
  if (!file) return null;
  return <img src={`/icons/domain/${file}.webp`} alt="" aria-hidden width={size} height={size} className={className} style={{ width: size, height: size }} />;
}

export function RarityIcon({ rarity, size = 14, className }: { rarity: string; size?: number; className?: string }) {
  const file = RARITY_FILES[rarity];
  if (!file)
    // Overnumbered, Promo and other special rarities: a plain star.
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden className={className}>
        <path d="m8 1.5 1.9 4.3 4.6.4-3.5 3 1.1 4.6L8 11.4l-4.1 2.4L5 9.2l-3.5-3 4.6-.4Z" fill="#7b48c4" />
      </svg>
    );
  return <img src={`/icons/rarity/${file}.webp`} alt="" aria-hidden width={size} height={size} className={className} style={{ width: size, height: size }} />;
}
