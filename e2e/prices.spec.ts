// Prices, end to end. Runs serially on prisma/e2e.db (see npm run e2e).
import path from "node:path";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { addDays } from "./helpers";
import { PrismaClient } from "@prisma/client";

test.describe.configure({ mode: "serial" });

const E2E_DB_URL = `file:${path.resolve(__dirname, "../prisma/e2e.db")}`;
const db = new PrismaClient({ datasources: { db: { url: E2E_DB_URL } } });
test.afterAll(() => db.$disconnect());

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
/** Distinct, TCGplayer-priced, single-printing-friendly cards. */
async function pricedVariants(n: number) {
  const rows = await db.priceSnapshot.findMany({
    where: { source: "TCGPLAYER", market: { gt: 100 } },
    distinct: ["variantId"],
    take: 400,
    include: { variant: { include: { card: { select: { id: true, name: true } } } } },
  });
  const seen = new Set<string>();
  const out: { variantId: string; cardId: string; name: string }[] = [];
  for (const r of rows) {
    if (seen.has(r.variant.card.id) || r.variant.card.name.includes("(")) continue;
    seen.add(r.variant.card.id);
    out.push({ variantId: r.variantId, cardId: r.variant.card.id, name: r.variant.card.name });
    if (out.length === n) break;
  }
  return out;
}

test("running the price job twice on one day keeps one snapshot per variant per source", async () => {
  test.setTimeout(240_000);
  const run = () =>
    execFileSync("npx", ["tsx", "scripts/sync-prices.ts"], { env: { ...process.env, DATABASE_URL: E2E_DB_URL }, cwd: path.resolve(__dirname, ".."), stdio: "pipe" });
  run();
  const first = await db.priceSnapshot.count({ where: { day: today } });
  run();
  const second = await db.priceSnapshot.count({ where: { day: today } });
  expect(second).toBe(first);
  const dupes = await db.priceSnapshot.groupBy({ by: ["variantId", "source", "day"], _count: true, having: { variantId: { _count: { gt: 1 } } } });
  expect(dupes).toHaveLength(0);
});

test("a reported local price shows on the card page with where it was seen", async ({ page }) => {
  const [, d] = await pricedVariants(2);
  await page.goto(`/cards/${d.cardId}?v=${d.variantId}`);
  await page.getByRole("button", { name: "Report local price" }).click();
  await page.getByLabel("Price", { exact: true }).fill("777");
  await page.getByLabel("Where").fill("Facebook group");
  await page.getByRole("button", { name: "Save local price" }).click();
  await expect(page.getByText("Local price saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("src-local")).toContainText("฿777.00");
  await expect(page.getByTestId("src-local")).toContainText("Facebook group");
});

test("every price shows its source and when it was updated", async ({ page }) => {
  const [a] = await pricedVariants(1);
  await page.goto(`/cards/${a.cardId}?v=${a.variantId}`);
  await expect(page.getByTestId("src-tcgplayer")).toContainText(/TCGplayer market · \d{1,2} \w{3}, \d{2}:\d{2}/);
});

test("Market shows the top gainers and losers by value changed", async ({ page }) => {
  // Fixture: prices from 7 days ago, two printings moved up and two down by different amounts.
  const [a, b, c, d] = await pricedVariants(4);
  const weekAgo = addDays(today, -7);
  const now = async (id: string) => (await db.priceSnapshot.findFirstOrThrow({ where: { variantId: id, source: "TCGPLAYER", day: today } })).market!;
  const set = async (id: string, market: number) =>
    db.priceSnapshot.upsert({
      where: { variantId_source_day: { variantId: id, source: "TCGPLAYER", day: weekAgo } },
      update: { market },
      create: { variantId: id, source: "TCGPLAYER", day: weekAgo, market, currency: "USD" },
    });
  await set(a.variantId, (await now(a.variantId)) - 50_000); // +$500: biggest gain
  await set(b.variantId, Math.max(1, (await now(b.variantId)) - 40_000));
  await set(c.variantId, (await now(c.variantId)) + 60_000); // −$600: biggest loss
  await set(d.variantId, (await now(d.variantId)) + 45_000);

  await page.goto("/dashboard");
  await expect(page.getByTestId("top-gainers").getByRole("listitem").first()).toContainText(a.name);
  await expect(page.getByTestId("top-losers").getByRole("listitem").first()).toContainText(c.name);
  expect(await page.getByTestId("top-gainers").getByRole("listitem").count()).toBeLessThanOrEqual(10);
  await expect(page.getByTestId("market-breadth")).toContainText("up");
  await expect(page.getByTestId("market-total")).toContainText(/\d/);

  // View all opens the full table, keeping the period; a filter narrows the list.
  await page.getByTestId("top-gainers-more").click();
  await expect(page).toHaveURL(/\/dashboard\/movers\?.*dir=up/);
  await expect(page.getByTestId("movers-table").getByRole("row").nth(1)).toContainText(a.name);
  await page.goto(`/dashboard/movers?dir=down&q=${encodeURIComponent(c.name)}`);
  await expect(page.getByTestId("movers-table").getByRole("row").nth(1)).toContainText(c.name);
  await page.goto("/dashboard");

  // Only today and a week ago exist: 30 days has no history yet.
  await page.getByRole("link", { name: "30 days" }).click();
  await expect(page).toHaveURL(/period=30d/);
  await expect(page.locator("main")).toContainText("Not enough price history for 30 days");
});
