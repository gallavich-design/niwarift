// One tokens file for Riftbound domain accents (spec §7). Used by chips, stripes and charts.
// Domain names come from Riftcodex /index/domains. Hues approximate the in-game domain icons.
// TODO verify: hues against official Riftbound domain iconography.

/** fg and bg mix the domain hue with the theme's ink and sheet, so tints work in light and dark. */
function tone(solid: string) {
  return { solid, fg: `color-mix(in srgb, ${solid} 72%, var(--ink))`, bg: `color-mix(in srgb, ${solid} 14%, var(--sheet))` };
}

export const DOMAIN_COLORS: Record<string, { fg: string; bg: string; solid: string }> = {
  Fury: tone("#C8372D"),
  Calm: tone("#2E8B57"),
  Mind: tone("#2F6BD1"),
  Body: tone("#D9781F"),
  Chaos: tone("#7B48C4"),
  Order: tone("#C9A019"),
  Colorless: tone("#8A8F98"),
};

export const DOMAIN_ORDER = ["Fury", "Calm", "Mind", "Body", "Chaos", "Order", "Colorless"];

export function domainColor(name: string) {
  return DOMAIN_COLORS[name] ?? DOMAIN_COLORS.Colorless;
}
