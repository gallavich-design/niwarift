import { describe, expect, it } from "vitest";
import { banKey, OFFICIAL_BANS } from "@/config/banList";
import { currentBanEntries, currentBans, isBanned } from "./data";

describe("ban list", () => {
  it("matches names regardless of case, apostrophes and comma vs dash", () => {
    expect(banKey("Draven, Vanquisher")).toBe(banKey("draven - vanquisher"));
    expect(banKey("Zhonya's Hourglass")).toBe(banKey("Zhonya’s Hourglass"));
    expect(isBanned("Draven - Vanquisher", ["Draven, Vanquisher"])).toBe(true);
    expect(isBanned("Draven, Glorious Executioner", ["Draven, Vanquisher"])).toBe(false);
  });

  it("applies official bans from their effective day", () => {
    const official = [{ name: "Riven, Broken Blade", effectiveOn: "2026-11-23" }];
    expect(currentBans(official, [], "2026-11-22")).toEqual([]);
    expect(currentBans(official, [], "2026-11-23")).toEqual(["Riven, Broken Blade"]);
  });

  it("lets rulings entered under Errata & bans add to or lift the official list", () => {
    const official = [{ name: "Called Shot", effectiveOn: "2026-03-31" }];
    expect(currentBans(official, [{ day: "2026-12-01", name: "Called Shot", ban: false }], "2026-12-14")).toEqual([]);
    expect(currentBans(official, [{ day: "2026-12-01", name: "Some Card", ban: true }], "2026-12-14").sort()).toEqual(["Called Shot", "Some Card"]);
    // An older unban doesn't lift a later official ban.
    expect(currentBans(official, [{ day: "2026-01-01", name: "Called Shot", ban: false }], "2026-12-14")).toEqual(["Called Shot"]);
  });

  it("has every official ban in force today with a valid date", () => {
    for (const b of OFFICIAL_BANS) expect(b.effectiveOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(currentBans(OFFICIAL_BANS, [], "2026-12-14")).toHaveLength(OFFICIAL_BANS.length);
  });

  it("gives each ban the day it started, keeping the first day when re-banned", () => {
    const official = [{ name: "Called Shot", effectiveOn: "2026-03-31" }];
    expect(currentBanEntries(official, [{ day: "2026-05-01", name: "Called Shot", ban: true }], "2026-12-14")).toEqual([{ name: "Called Shot", since: "2026-03-31", official: true }]);
    const reban = [
      { day: "2026-05-01", name: "Called Shot", ban: false },
      { day: "2026-06-01", name: "Called Shot", ban: true },
    ];
    expect(currentBanEntries(official, reban, "2026-12-14")).toEqual([{ name: "Called Shot", since: "2026-06-01", official: false }]);
  });
});
