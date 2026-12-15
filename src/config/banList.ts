// Riot's official Riftbound ban list (Standard constructed), applied to every deck on its effective day.
// Rulings entered under Errata & bans are merged with this by date, so an UNBAN entered there lifts
// a ban here and a BAN entered there adds to it.
//
// Source: Riot's ban announcements on playriftbound.com (news → announcements), checked 2026-12-15:
//  announcing-riftbounds-first-bans (effective 2026-03-31), july-ban-list-updates (2026-07-24),
//  september-ban-list-updates-effective-september-18-2026, radiance-ban-list-updates-effective-november-23-2026.
// Battlefields are listed too: deck validation matches banned names in every section.
// When Riot announces a new wave, add it here.

export interface OfficialBan {
  name: string;
  effectiveOn: string; // YYYY-MM-DD
}

const wave = (effectiveOn: string, names: string[]): OfficialBan[] => names.map((name) => ({ name, effectiveOn }));

export const OFFICIAL_BANS: OfficialBan[] = [
  ...wave("2026-03-31", ["Called Shot", "Draven, Vanquisher", "Fight or Flight", "Scrapheap", "Dreaming Tree", "Obelisk of Power", "Reaver's Row"]),
  ...wave("2026-07-24", ["Stealthy Pursuer", "The Arena's Greatest", "Aspirant's Climb"]),
  ...wave("2026-09-18", ["Ekko, Recurrent", "Stacked Deck"]),
  ...wave("2026-11-23", [
    "Riven, Broken Blade",
    "Zhonya's Hourglass",
    "Stellacorn Herder",
    "Nocturne, Horrifying",
    "Rhasa the Sunderer",
    "Brynhir Thundersong",
    "Dazzling Aurora",
    "Baited Hook",
    "Emperor's Dais",
    "Star Spring",
  ]),
];

/**
 * Card names compared loosely: case, accents, apostrophe styles, punctuation (", " vs " - ") and a
 * leading "The" don't matter, so "Draven - Vanquisher" matches "Draven, Vanquisher" and
 * "Dreaming Tree" matches "The Dreaming Tree" (Riot writes it both ways).
 */
export function banKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "");
}
