// Prices, end to end. Runs serially on prisma/e2e.db (see npm run e2e).
import path from "node:path";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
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
