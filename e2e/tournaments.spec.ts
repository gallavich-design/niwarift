import { expect, test } from "@playwright/test";

// Live data from BoundRift: the page either lists events or says the data isn't available — never errors.
test("tournaments screen loads with its source credit", async ({ page }) => {
  await page.goto("/tournaments");
  await expect(page.getByRole("heading", { name: "Tournaments" })).toBeVisible();
  await expect(page.getByTestId("boundrift-credit")).toBeVisible();
  await expect(page.getByTestId("event-list").or(page.getByTestId("tournament-notice"))).toBeVisible();
});
