// Riot's official Riftbound ban list (Standard constructed), applied to every deck on its effective day.
// Rulings entered under Errata & bans are merged with this by date, so an UNBAN entered there lifts
// a ban here and a BAN entered there adds to it.
//
// Sources, checked 2026-12-14:
//  - 2026-03-31: riftbound.leagueoflegends.com "Eyes on Lille" (official) names the first four bans.
//  - Later waves: community ban-list round-ups (riftbound.zone, riftcompare.com, nacionale.com) of
//    Riot's announcements; the 2026-11-23 wave is Riot's "Radiance Ban List Updates" (13 Nov 2026).
// Battlefields are listed too: deck validation matches banned names in every section.
// TODO verify each later wave against the official announcement when Riot's site can be checked.

export interface OfficialBan {
  name: string;
  effectiveOn: string; // YYYY-MM-DD
}

const wave = (effectiveOn: string, names: string[]): OfficialBan[] => names.map((name) => ({ name, effectiveOn }));

export const OFFICIAL_BANS: OfficialBan[] = [
  ...wave("2026-03-31", ["Called Shot", "Draven, Vanquisher", "Fight or Flight", "Scrapheap", "The Dreaming Tree", "Obelisk of Power", "Reaver's Row"]),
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
 * Card names compared loosely: case, accents, apostrophe styles and punctuation (", " vs " - ")
 * don't matter, so "Draven - Vanquisher" and "Draven, Vanquisher" are the same card.
 */
export function banKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
