// Rulings: bans, errata and rotation. Runs serially on prisma/e2e.db.
import { expect, test, type Page } from "@playwright/test";
import { addDays, db, legalList, today } from "./helpers";

test.describe.configure({ mode: "serial" });

async function importDeck(page: Page, name: string, text: string) {
  await page.goto("/decks/new");
  await page.getByLabel("Deck name").fill(name);
  await page.getByLabel("Decklist", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Import deck" }).click();
  await expect(page).toHaveURL(/\/decks\/(?!new$)[^/]+$/);
  return page.url();
}

async function addRuling(page: Page, opts: { type: "Errata" | "Ban" | "Rotation"; title: string; date?: string; card?: string; setCode?: string; newText?: (old: string) => string }) {
  await page.goto("/rulings/new");
  await page.getByText(opts.type, { exact: true }).click();
  await page.getByLabel("Title").fill(opts.title);
  if (opts.date) await page.getByLabel("Takes effect").fill(opts.date);
  if (opts.card) {
    await page.getByPlaceholder("Type a card name").fill(opts.card);
    await page.getByRole("option").filter({ hasText: opts.card }).first().getByRole("button").click();
    await expect(page.getByRole("button", { name: `Remove ${opts.card}` })).toBeVisible();
  }
  if (opts.setCode) await page.getByLabel("Set leaving Standard").selectOption(opts.setCode);
  if (opts.newText) {
    const oldBox = page.getByLabel("Old text");
    await expect(oldBox).not.toHaveValue("");
    await page.getByLabel("New text").fill(opts.newText(await oldBox.inputValue()));
  }
  await page.getByRole("button", { name: "Save ruling" }).click();
  await expect(page).toHaveURL(/\/rulings\/[^/]+\?saved=/);
  return page.url().split("?")[0];
}

async function deleteRuling(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole("button", { name: "Delete ruling" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/rulings$/);
}

let deckUrl = "";
let list: Awaited<ReturnType<typeof legalList>>;

test("a ban on a card in my deck marks the deck not legal", async ({ page }) => {
  list = await legalList();
  deckUrl = await importDeck(page, "E2E Rulings Deck", list.text);
  await expect(page.getByTestId("legal-badge")).toHaveText("Legal");

  const card = list.main[0];
  const ruling = await addRuling(page, { type: "Ban", title: "E2E ban list", card });
  await expect(page.getByRole("status")).toContainText("Saved.");

  await page.goto("/rulings");
  await expect(page.getByTestId("rulings")).toContainText("E2E ban list");

  await page.goto(deckUrl);
  await expect(page.getByTestId("legal-badge")).not.toHaveText("Legal");
  await expect(page.getByTestId("legality")).toContainText(`${card} is banned.`);
  await expect(page.getByTestId("deck-notices")).toContainText(`${card} banned — deck no longer legal`);

  // unbanning (deleting the ban) makes it legal again
  await deleteRuling(page, ruling);
  await page.goto(deckUrl);
  await expect(page.getByTestId("legal-badge")).toHaveText("Legal");
});

test("an errata shows the old vs new text diff on the card page", async ({ page }) => {
  const card = await db.card.findFirst({ where: { name: list.main[1] } });
  await addRuling(page, { type: "Errata", title: "E2E errata", card: card!.name, newText: (old) => `${old} Then draw 1.` });
  await page.goto(`/cards/${card!.id}`);
  const diff = page.getByTestId("errata-diff");
  await expect(diff).toBeVisible();
  await expect(diff.locator("ins")).toContainText("Then");
  await expect(diff.locator("ins")).toContainText("1.");
  await page.goto(deckUrl);
  await expect(page.getByTestId("deck-notices")).toContainText(`1 card in this deck errata'd on ${today}`);
});

test("a rotation date shows 'rotates in N months' on decks and on the card page", async ({ page }) => {
  const legend = await db.card.findFirst({ where: { name: list.legend }, include: { set: true } });

  const date = addDays(today, 95);
  const ruling = await addRuling(page, { type: "Rotation", title: "E2E rotation", date, setCode: legend!.set.code });
  await page.goto(deckUrl);
  await expect(page.getByTestId("deck-notices")).toContainText(/rotates? in 3 months/);
  await page.goto(`/cards/${legend!.id}`);
  await expect(page.getByTestId("rotation-chip")).toHaveText(`${legend!.set.code} rotates in 3 months`);
  await deleteRuling(page, ruling);
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("no horizontal scroll on the new pages, and the More menu reaches every screen", async ({ page }) => {
    for (const p of ["/rulings", "/rulings/new"]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), p).toBeLessThanOrEqual(0);
    }
    await page.getByRole("button", { name: "More" }).click();
    for (const label of ["Errata & bans", "Settings"]) await expect(page.locator("#more-menu").getByRole("link", { name: label })).toBeVisible();
    for (const label of ["Market", "Cards", "Decks", "Trade"]) await expect(page.getByRole("navigation", { name: "Main" }).last().getByRole("link", { name: label, exact: true })).toBeVisible();
  });
});
