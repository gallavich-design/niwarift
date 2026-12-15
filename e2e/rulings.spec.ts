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

// Rulings now arrive automatically (official ban list, card-sync errata); tests insert them directly.
async function addRuling(opts: { type: "ERRATA" | "BAN" | "ROTATION"; title: string; date?: string; card?: string; setCode?: string; newText?: (old: string) => string }) {
  const card = opts.card ? await db.card.findFirstOrThrow({ where: { name: opts.card } }) : null;
  const r = await db.rulingEvent.create({
    data: {
      type: opts.type,
      title: opts.title,
      effectiveOn: new Date(`${opts.date ?? today}T00:00:00Z`),
      setCode: opts.setCode ?? null,
      oldText: opts.newText ? card!.rulesText : null,
      newText: opts.newText ? opts.newText(card!.rulesText ?? "") : null,
      cards: card ? { create: [{ cardId: card.id }] } : undefined,
    },
  });
  if (opts.setCode) await db.set.update({ where: { code: opts.setCode }, data: { rotatesOn: r.effectiveOn } });
  return `/rulings/${r.id}`;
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
  const ruling = await addRuling({ type: "BAN", title: "E2E ban list", card });

  await page.goto("/rulings");
  await expect(page.getByTestId("ban-list")).toContainText(card);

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
  await addRuling({ type: "ERRATA", title: "E2E errata", card: card!.name, newText: (old) => `${old} Then draw 1.` });
  await page.goto("/rulings?show=errata");
  await expect(page.getByTestId("errata-item").first()).toContainText(card!.name);
  await expect(page.getByTestId("errata-item").first().getByTestId("errata-diff").locator("ins")).toContainText("Then");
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
  const ruling = await addRuling({ type: "ROTATION", title: "E2E rotation", date, setCode: legend!.set.code });
  await page.goto(deckUrl);
  await expect(page.getByTestId("deck-notices")).toContainText(/rotates? in 3 months/);
  await page.goto(`/cards/${legend!.id}`);
  await expect(page.getByTestId("rotation-chip")).toHaveText(`${legend!.set.code} rotates in 3 months`);
  await deleteRuling(page, ruling);
});

test("Riot's official bans are listed without entering anything", async ({ page }) => {
  await page.goto("/rulings?show=bans");
  await expect(page.getByTestId("ban-list")).toContainText("Banned in Standard");
  await expect(page.getByTestId("banned-card").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Add ruling" })).toHaveCount(0);
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("no horizontal scroll on the new pages, and the More menu reaches every screen", async ({ page }) => {
    for (const p of ["/rulings", "/rulings?show=errata"]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), p).toBeLessThanOrEqual(0);
    }
    await page.getByRole("button", { name: "More" }).click();
    for (const label of ["Errata & bans", "Settings"]) await expect(page.locator("#more-menu").getByRole("link", { name: label })).toBeVisible();
    for (const label of ["Market", "Cards", "Decks", "Trade"]) await expect(page.getByRole("navigation", { name: "Main" }).last().getByRole("link", { name: label, exact: true })).toBeVisible();
  });
});
