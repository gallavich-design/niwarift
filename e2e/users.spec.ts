// Admin Users page (list, reset link, delete) and Forgot password. Runs on prisma/e2e.db.
import { expect, test } from "@playwright/test";
import { hashPassword } from "../src/lib/auth/password";
import { db } from "./helpers";

test.describe.configure({ mode: "serial" });
test.afterAll(() => db.$disconnect());

const email = `member-${Date.now()}@example.test`;

test("Admin sees users, makes a reset link, the user resets their password, admin deletes them", async ({ page, browser }) => {
  const u = await db.user.create({ data: { email, name: "Member", passwordHash: await hashPassword("old password 1"), settings: { create: {} } } });
  await db.deck.create({ data: { userId: u.id, name: "Member deck" } }).catch(() => {});

  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Users", exact: true }).first()).toBeVisible();
  await page.goto("/admin/users");
  const row = page.getByTestId("user-row").filter({ hasText: email });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Never");

  await row.getByRole("button", { name: `Reset link for ${email}` }).click();
  const link = await row.locator("input[readonly]").inputValue();
  expect(link).toContain("/reset-password?token=");

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const v = await visitor.newPage();
  const url = new URL(link);
  await v.goto(url.pathname + url.search);
  const form = v.getByTestId("reset-form");
  await form.getByLabel("New password", { exact: true }).fill("brand new password");
  await form.getByLabel("Confirm new password").fill("brand new password");
  await form.getByRole("button", { name: /Save new password/ }).click();
  await expect(v).toHaveURL(/\/dashboard$/);
  // The link works once only.
  await v.goto(url.pathname + url.search);
  await expect(v.getByText("This link doesn't work")).toBeVisible();
  // A member doesn't see the Users page.
  expect((await v.goto("/admin/users"))?.status()).toBe(404);
  await visitor.close();

  const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  expect(after.lastLoginAt).not.toBeNull();

  await page.reload();
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("user-row").filter({ hasText: email }).getByTestId("delete-user").click();
  await expect(page.getByTestId("user-row").filter({ hasText: email })).toHaveCount(0);
  expect(await db.user.findUnique({ where: { id: u.id } })).toBeNull();
});

test("Forgot password is linked from log-in and explains when email isn't set up", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const p = await ctx.newPage();
  await p.goto("/login");
  await p.getByRole("link", { name: "Forgot password?" }).click();
  await expect(p).toHaveURL(/\/forgot-password$/);
  await p.getByTestId("forgot-form").getByLabel("Email").fill("someone@example.test");
  await p.getByRole("button", { name: "Send reset link" }).click();
  await expect(p.getByText(/Ask the site admin for a reset link/)).toBeVisible();
  await ctx.close();
});
