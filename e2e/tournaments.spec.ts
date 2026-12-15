import { expect, test } from "@playwright/test";

// The e2e server runs without a TopDeck.gg key, so the screen explains how to add one.
test("tournaments screen asks for a TopDeck.gg key when none is set", async ({ page }) => {
  test.skip(!!process.env.TOPDECK_API_KEY, "a key is set");
  await page.goto("/tournaments");
  await expect(page.getByRole("heading", { name: "Tournaments" })).toBeVisible();
  await expect(page.getByTestId("tournament-notice")).toContainText("TopDeck.gg");
  await expect(page.getByRole("link", { name: "topdeck.gg/developers" })).toBeVisible();
});
