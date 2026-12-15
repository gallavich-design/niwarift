// The Cards page card-size choice (1 = smallest … 5 = biggest), kept in a cookie so the server renders it.
export const CARD_SIZE_COOKIE = "nw_card_size";
export const CARD_SIZES = [1, 2, 3, 4, 5] as const;
export const DEFAULT_CARD_SIZE = 3;

export function cardSizeFrom(v: string | undefined): number {
  const n = Number(v);
  return CARD_SIZES.includes(n as (typeof CARD_SIZES)[number]) ? n : DEFAULT_CARD_SIZE;
}
