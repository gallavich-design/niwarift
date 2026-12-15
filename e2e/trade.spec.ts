// Trade and PWA, end to end. Runs serially on prisma/e2e.db (see npm run e2e).
import { expect, test, devices } from "@playwright/test";
import { db } from "./helpers";

test.describe.configure({ mode: "serial" });
test.afterAll(() => db.$disconnect());

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const minorOf = (text: string) => Math.round(Number(text.replace(/[^\d.]/g, "")) * 100);

/** Cards with one printing and a TCGplayer price, so the picker selects without a second step. */
async function pricedSinglePrintCards(n: number, skip = 0) {
  const snaps = await db.priceSnapshot.findMany({
    where: { source: "TCGPLAYER", market: { gt: 50 } },
    distinct: ["variantId"],
    take: 600,
    include: { variant: { include: { card: { include: { _count: { select: { variants: true } } } } } } },
  });
  const out: { variantId: string; cardId: string; name: string }[] = [];
  const seen = new Set<string>();
  for (const s of snaps) {
    const c = s.variant.card;
    if (seen.has(c.id) || c._count.variants !== 1 || /[(),]/.test(c.name)) continue;
    seen.add(c.id);
    out.push({ variantId: s.variantId, cardId: c.id, name: c.name });
  }
  return out.slice(skip, skip + n);
}

test("Trade calculator unit prices match the card pages, and totals add up", async ({ page }) => {
  const [give, get] = await pricedSinglePrintCards(2, 3);
  await page.goto("/trade");
  await page.getByTestId("trade-mine").getByPlaceholder("Type a card name").fill(give.name);
  await page.getByRole("option", { name: new RegExp(`^${esc(give.name)}`) }).first().click();
  await page.getByTestId("trade-theirs").getByPlaceholder("Type a card name").fill(get.name);
  await page.getByRole("option", { name: new RegExp(`^${esc(get.name)}`) }).first().click();
  await page.getByTestId("trade-mine").getByLabel(`Quantity of ${give.name}`).fill("3");

  const mineUnit = page.getByTestId("trade-mine").getByTestId("trade-unit");
  const theirsUnit = page.getByTestId("trade-theirs").getByTestId("trade-unit");
  await expect(mineUnit).toHaveText(/฿/);
  await expect(theirsUnit).toHaveText(/฿/);
  const mu = (await mineUnit.textContent())!;
  const tu = (await theirsUnit.textContent())!;
  await expect(page.getByTestId("trade-mine-total")).toHaveText(`฿${((minorOf(mu) * 3) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`);
  await expect(page.getByTestId("trade-theirs-total")).toHaveText(tu);
  await expect(page.getByTestId("trade-summary")).toContainText(/in (your|their) favour|even trade/);

  for (const [card, unit] of [
    [give, mu],
    [get, tu],
  ] as const) {
    await page.goto(`/cards/${card.cardId}`);
    await expect(page.getByTestId("src-tcgplayer")).toContainText(`≈ ${unit}`);
  }
});

test("Haves/wants share link shows a read-only list", async ({ page }) => {
  const [card] = await pricedSinglePrintCards(1, 6);
  await page.goto("/trade/lists");
  await page.getByTestId("list-HAVE").getByPlaceholder("Type a card name").fill(card.name);
  await page.getByRole("option", { name: new RegExp(`^${esc(card.name)}`) }).first().click();
  await expect(page.getByTestId("list-HAVE").getByText(card.name)).toBeVisible();
  await page.getByRole("button", { name: "Create share link" }).click();
  const url = (await page.getByTestId("trade-share-url").textContent())!;
  await page.goto(new URL(url).pathname);
  await expect(page.getByTestId("shared-haves")).toContainText(card.name);
  await expect(page.getByText("Shared trade list · read only")).toBeVisible();
});

test.describe("PWA", () => {
  const { defaultBrowserType: _ignored, ...pixel } = devices["Pixel 7"];
  void _ignored;
  test.use(pixel);
  test("is installable on a phone", async ({ page }) => {
    const m = await (await page.request.get("/manifest.webmanifest")).json();
    expect(m.display).toBe("standalone");
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    for (const i of m.icons) expect((await page.request.get(i.src)).ok()).toBeTruthy();
    await page.goto("/cards");
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toMatch(/\/$/);
    const cdp = await page.context().newCDPSession(page);
    const { installabilityErrors } = (await cdp.send("Page.getInstallabilityErrors")) as { installabilityErrors: { errorId: string }[] };
    expect(installabilityErrors.map((e) => e.errorId)).toEqual([]);
    // Bottom nav: the four main screens; Tournaments, Errata & bans and Settings under "More".
    for (const name of ["Market", "Cards", "Decks", "Trade"]) await expect(page.getByRole("navigation", { name: "Main" }).last().getByRole("link", { name, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "More" }).click();
    for (const name of ["Tournaments", "Errata & bans", "Settings"]) await expect(page.locator("#more-menu").getByRole("link", { name })).toBeVisible();
  });
});
