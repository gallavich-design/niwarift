// Allowed values for String columns in the Prisma schema (SQLite has no enums).

export const VARIANT_ARTS = ["STANDARD", "ALTERNATE", "OVERNUMBERED", "SIGNATURE", "PROMO", "METAL"] as const;
export type VariantArt = (typeof VARIANT_ARTS)[number];

export const FINISHES = ["NORMAL", "FOIL"] as const;
export type Finish = (typeof FINISHES)[number];

export const GRADING_COMPANIES = ["PSA", "BGS", "CGC", "OTHER"] as const;

export const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const ART_LABEL: Record<VariantArt, string> = {
  STANDARD: "Standard",
  ALTERNATE: "Alternate art",
  OVERNUMBERED: "Overnumbered",
  SIGNATURE: "Signature",
  PROMO: "Promo",
  METAL: "Metal",
};

export const PRICE_SOURCES = ["TCGPLAYER", "LOCAL", "CARDMARKET", "MANUAL"] as const;
export type PriceSource = (typeof PRICE_SOURCES)[number];

export const CURRENCIES = ["THB", "USD", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const SOURCE_LABEL: Record<string, string> = {
  TCGPLAYER: "TCGplayer market",
  LOCAL: "Local (Thailand)",
  CARDMARKET: "Cardmarket trend",
  MANUAL: "Manual",
  DEMO: "Demo prices",
};

export function isCurrencyCode(c: string): c is Currency {
  return (CURRENCIES as readonly string[]).includes(c);
}
