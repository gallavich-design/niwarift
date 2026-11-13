import { describe, expect, it } from "vitest";
import { bangkokInstant, bangkokParts, eventIcs, groupEvents, ordinal, relativeDay, resultLine, timeOfDay, weekday } from "./events";

describe("Bangkok time", () => {
  it("enters and shows times in Bangkok (UTC+7)", () => {
    const at = bangkokInstant("2026-11-20", "18:30");
    expect(at.toISOString()).toBe("2026-11-20T11:30:00.000Z");
    expect(bangkokParts(at)).toEqual({ day: "2026-11-20", time: "18:30" });
    expect(timeOfDay(at)).toBe("18:30");
    expect(weekday(at)).toBe("Fri");
    // Late night in Bangkok is the previous day in UTC — the day must stay Bangkok's.
    expect(bangkokParts(bangkokInstant("2026-11-21", "01:00"))).toEqual({ day: "2026-11-21", time: "01:00" });
  });
});

describe("grouping", () => {
  const now = bangkokInstant("2026-11-13", "17:00"); // a Friday
  const ev = (id: string, day: string, time = "18:00", extra: object = {}) => ({ id, startsAt: bangkokInstant(day, time), status: "INTERESTED", ...extra });
  const events = [
    ev("later", "2026-11-27"),
    ev("tonight", "2026-11-13", "19:00"),
    ev("thu", "2026-11-19"),
    ev("lastweek", "2026-11-06"),
    ev("earlier-today", "2026-11-13", "10:00"), // ended (4 h default)
    ev("running", "2026-11-13", "12:00", { endsAt: bangkokInstant("2026-11-13", "20:00") }),
  ];
  it("splits this week / later / past, soonest first and newest past first", () => {
    const g = groupEvents(events, now);
    expect(g.thisWeek.map((e) => e.id)).toEqual(["running", "tonight", "thu"]);
    expect(g.later.map((e) => e.id)).toEqual(["later"]);
    expect(g.past.map((e) => e.id)).toEqual(["earlier-today", "lastweek"]);
  });
  it("labels the next few days", () => {
    expect(relativeDay(bangkokInstant("2026-11-13", "23:30"), now)).toBe("Today");
    expect(relativeDay(bangkokInstant("2026-11-14", "00:30"), now)).toBe("Tomorrow");
    expect(relativeDay(bangkokInstant("2026-11-18", "12:00"), now)).toBe("In 5 days");
    expect(relativeDay(bangkokInstant("2026-11-27", "12:00"), now)).toBeNull();
  });
});

describe("results", () => {
  it("writes placing and record", () => {
    expect(ordinal(1)).toBe("1st");
    expect(ordinal(12)).toBe("12th");
    expect(ordinal(22)).toBe("22nd");
    expect(resultLine({ placing: 2, players: 16, wins: 3, losses: 1, draws: 0 })).toBe("2nd of 16 · 3–1–0");
    expect(resultLine({ wins: 2, losses: 2 })).toBe("2–2–0");
    expect(resultLine({})).toBeNull();
  });
});

describe("calendar file", () => {
  it("is a valid single-event iCalendar in UTC with escaped text", () => {
    const ics = eventIcs(
      { id: "e1", title: "Nexus Night; Pod 1, Bangkok", startsAt: bangkokInstant("2026-11-20", "18:30"), url: "https://playriftbound.com/en-US/events/1", kind: "Nexus Night" },
      { name: "Some Store", area: "Siam", city: "Bangkok" },
      new Date("2026-11-13T00:00:00Z"),
    );
    expect(ics).toContain("BEGIN:VCALENDAR\r\nVERSION:2.0");
    expect(ics).toContain("DTSTART:20261120T113000Z");
    expect(ics).toContain("DTEND:20261120T143000Z"); // 3 h default
    expect(ics).toContain("SUMMARY:Nexus Night\\; Pod 1\\, Bangkok");
    expect(ics).toContain("LOCATION:Some Store\\, Siam\\, Bangkok");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
});
