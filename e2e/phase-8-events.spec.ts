// Events: your own tracker of Riftbound events, Bangkok first.
import { expect, test } from "@playwright/test";
import { addDays, db, today } from "./helpers";

test.describe.configure({ mode: "serial" });
test.afterAll(() => db.$disconnect());

test("an empty Events screen points to the official finder and to adding an event", async ({ page }) => {
  await page.goto("/events");
  await expect(page.getByTestId("events-empty")).toBeVisible();
  await expect(page.getByRole("link", { name: /Find events/ }).first()).toHaveAttribute("href", "https://playriftbound.com");
  // Linked from the sidebar.
  await expect(page.getByRole("navigation").getByRole("link", { name: "Events" }).first()).toBeVisible();
});

test("adding an upcoming event with a new venue shows it this week, with its link and a calendar file", async ({ page }) => {
  const tomorrow = addDays(today, 1);
  await page.goto("/events/new");
  const form = page.getByTestId("event-form");
  await form.getByLabel("Event name").fill("E2E Nexus Night");
  await form.getByLabel(/Official link/).fill("https://playriftbound.com/en-US/events/123");
  await form.getByLabel(/Kind of event/).fill("Nexus Night");
  await form.getByLabel(/Format/).fill("Constructed");
  await form.getByLabel("Date").fill(tomorrow);
  await form.getByLabel("Starts").fill("18:30");
  await form.getByLabel(/Ends/).fill("22:00");
  await form.getByTestId("venue-new-name").fill("E2E Card Store");
  await form.getByLabel(/^Area/).fill("Siam");
  await form.getByLabel(/Entry fee/).fill("150");
  await form.getByText("Registered", { exact: true }).click();
  await form.getByTestId("event-save").click();

  await expect(page).toHaveURL(/\/events\?saved=/);
  const row = page.getByTestId("events-week").getByTestId("event-row").filter({ hasText: "E2E Nexus Night" });
  await expect(row).toContainText("Tomorrow");
  await expect(row).toContainText("18:30–22:00 · Nexus Night · Constructed");
  await expect(row).toContainText("E2E Card Store · Siam · ฿150.00");
  await expect(row.getByTestId("event-status")).toHaveValue("REGISTERED");
  await expect(row.getByRole("link", { name: /Event page/ })).toHaveAttribute("href", "https://playriftbound.com/en-US/events/123");
  await expect(page.getByTestId("venues")).toContainText("E2E Card Store");

  // Calendar file in UTC: 18:30 Bangkok = 11:30Z.
  const ics = await page.request.get((await row.getByTestId("event-ics").getAttribute("href"))!);
  const body = await ics.text();
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(body).toContain(`DTSTART:${tomorrow.replace(/-/g, "")}T113000Z`);
  expect(body).toContain("LOCATION:E2E Card Store\\, Siam\\, Bangkok");

  // Status changes in place.
  await row.getByTestId("event-status").selectOption("INTERESTED");
  await expect.poll(async () => (await db.event.findFirstOrThrow({ where: { title: "E2E Nexus Night" } })).status).toBe("INTERESTED");
});

test("a past event records how it went, and the summary counts it", async ({ page }) => {
  const lastWeek = addDays(today, -6);
  await page.goto("/events/new");
  const form = page.getByTestId("event-form");
  await form.getByLabel("Event name").fill("E2E Pre-Rift");
  await form.getByLabel("Date").fill(lastWeek);
  await form.getByLabel("Starts").fill("13:00");
  await form.getByTestId("venue-select").selectOption({ label: "E2E Card Store · Siam" });
  await form.getByLabel(/Entry fee/).fill("500");
  await form.getByText("Went", { exact: true }).click();
  const results = form.getByTestId("event-results");
  await results.getByLabel(/Place/).fill("2");
  await results.getByLabel(/Players/).fill("16");
  await results.getByLabel("Wins").fill("3");
  await results.getByLabel("Losses").fill("1");
  await results.getByLabel("Draws").fill("0");
  await form.getByTestId("event-save").click();

  const row = page.getByTestId("events-past").getByTestId("event-row").filter({ hasText: "E2E Pre-Rift" });
  await expect(row.getByTestId("event-result")).toContainText("2nd of 16 · 3–1–0");
  const summary = page.getByTestId("events-summary");
  await expect(summary).toContainText("1events went");
  await expect(summary).toContainText("฿500");
  await expect(summary).toContainText("2ndbest finish");

  // A placing below the field size is refused.
  await row.getByRole("link", { name: "E2E Pre-Rift" }).click();
  await page.getByTestId("event-results").getByLabel(/Place/).fill("20");
  await page.getByTestId("event-save").click();
  await expect(page.getByTestId("event-form")).toContainText("Placing can't be lower than the number of players");
});

test("a venue moved to another city leaves the Bangkok list until you show all cities; deleting an event", async ({ page }) => {
  await page.goto("/events");
  await page.getByTestId("venues").getByRole("link", { name: "E2E Card Store" }).click();
  await page.getByTestId("venue-form").getByLabel("City").fill("Chiang Mai");
  await page.getByRole("button", { name: "Save venue" }).click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByTestId("event-row")).toHaveCount(0);
  await page.getByRole("group", { name: "City" }).getByRole("link", { name: "All cities" }).click();
  await expect(page.getByTestId("event-row")).toHaveCount(2);
  await expect(page.getByTestId("event-row").first()).toContainText("Chiang Mai");

  await page.getByRole("link", { name: "E2E Nexus Night" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/events$/);
  expect(await db.event.count({ where: { title: "E2E Nexus Night" } })).toBe(0);
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("no horizontal scroll on the events pages", async ({ page }) => {
    for (const p of ["/events?city=all", "/events/new"]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), p).toBeLessThanOrEqual(0);
    }
  });
});
