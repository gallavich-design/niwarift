// Chart series colours (light theme; DARK_* and darkSeriesColor() give the dark-theme versions).
// Validated 2026-10-26 with the dataviz validator against #ffffff, ALL pairs (any two sources can
// share a chart): "#1f4fb5,#eb6834,#1baf7a" → every hard check PASS (worst CVD ΔE 9.2, normal-vision
// ΔE 27.6). No 4th hue clears all pairs, so the manual override is drawn as a dashed neutral line
// (encoding, not colour).
// #1baf7a is < 3:1 on white → relief rule: these charts always ship a legend, direct last-value
// labels and a table view. Colour is fixed per source, never re-assigned by rank.

export const SOURCE_SERIES_COLOR: Record<string, string> = {
  TCGPLAYER: "#1f4fb5", // slot 1 — quill
  LOCAL: "#eb6834", // slot 2
  CARDMARKET: "#1baf7a", // slot 3
  MANUAL: "#474c56", // neutral ink, dashed
};

export const VALUE_COLOR = "#1f4fb5";
export const GRID_COLOR = "rgba(22,24,29,0.06)";
export const AXIS_TEXT = "#626873";

// Dark theme: the same hues, lightened enough to read on #181b21.
export const DARK_GRID_COLOR = "rgba(255,255,255,0.07)";
export const DARK_AXIS_TEXT = "#9aa0aa";
const DARK_SERIES: Record<string, string> = { "#1f4fb5": "#7aa5f5", "#eb6834": "#f08a5d", "#1baf7a": "#3ccf96", "#474c56": "#b9bec7" };
export function darkSeriesColor(c: string): string {
  return DARK_SERIES[c.toLowerCase()] ?? c;
}
