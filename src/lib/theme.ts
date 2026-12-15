// Colour theme: light (the default), dark, or follow the device. Kept in a cookie so the server
// renders the right colours from the first paint (no flash), for visitors and accounts alike.
export const THEME_COOKIE = "nw_theme";
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export function themeFrom(v: string | undefined): Theme {
  return (THEMES as readonly string[]).includes(v ?? "") ? (v as Theme) : "light";
}

export const THEME_COLOR = { light: "#fbfaf7", dark: "#111318" } as const;
