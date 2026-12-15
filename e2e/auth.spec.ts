// Accounts: open browsing, sign-up, log-in, log-out, and claiming the pre-accounts data. Runs on prisma/e2e.db.
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { db, E2E_AUTH_SECRET, E2E_DB_URL } from "./helpers";

test.describe.configure({ mode: "serial" });
test.use({ storageState: { cookies: [], origins: [] } }); // these tests start logged out
test.afterAll(() => db.$disconnect());

const ROOT = path.resolve(__dirname, "..");

/** Stops `npx next start` and the next-server it spawned (the whole process group). */
function stop(child: ChildProcess) {
  try {
    process.kill(-child.pid!, "SIGTERM");
  } catch {
    child.kill();
  }
}

async function startServer(port: number, env: Record<string, string>): Promise<ChildProcess> {
  const busy = await fetch(`http://localhost:${port}/manifest.webmanifest`).then(() => true, () => false);
  if (busy) throw new Error(`port ${port} is already in use — stop the old server first`);
  const child = spawn("npx", ["next", "start", "-p", String(port)], { cwd: ROOT, env: { ...process.env, DATABASE_URL: E2E_DB_URL, APP_PASSWORD: "", RIFT_LEDGER_OPEN: "", ...env }, stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(`http://localhost:${port}/manifest.webmanifest`);
      return child;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  stop(child);
  throw new Error(`server on ${port} didn't start`);
}

test("Visitors browse freely; saving needs an account", async ({ page }) => {
  for (const url of ["/dashboard", "/cards", "/rulings", "/tournaments", "/trade"]) {
    const r = await page.goto(url);
    expect(r?.status(), url).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
  }
  await expect(page.getByTestId("account-rail").getByRole("link", { name: "Log in" })).toBeVisible();
  for (const url of ["/decks", "/decks/new", "/trade/lists", "/settings"]) {
    await page.goto(url);
    const u = new URL(page.url());
    expect(u.pathname + u.search, url).toBe(`/login?next=${encodeURIComponent(url)}`);
  }
  expect((await page.request.get("/api/decks/cards?ids=x")).status()).toBe(401);
});

test("Register, log out, log in again", async ({ page }) => {
  const email = `new-${Date.now()}@example.test`;
  await page.goto("/decks");
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/register\?next=%2Fdecks$/);
  const form = page.getByTestId("register-form");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password", { exact: true }).fill("short");
  await form.getByLabel("Confirm password").fill("short");
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(form.getByText(/at least 8/i).first()).toBeVisible();
  await form.getByLabel("Password", { exact: true }).fill("a long enough password");
  await form.getByLabel("Confirm password").fill("a long enough password");
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/decks$/);
  const cookie = (await page.context().cookies()).find((c) => c.name === "nw_session")!;
  expect(cookie.httpOnly).toBe(true);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  expect(user.isAdmin).toBe(false);

  await page.goto("/settings");
  await expect(page.getByTestId("account-email")).toHaveText(email);
  await expect(page.getByRole("button", { name: "Sync now" })).toHaveCount(0); // admin only
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("account-rail").getByRole("link", { name: "Log in" })).toBeVisible();
  await page.goto("/decks");
  await expect(page).toHaveURL(/\/login\?next=%2Fdecks$/);

  const login = page.getByTestId("login-form");
  await login.getByLabel("Email").fill(email);
  await login.getByLabel("Password").fill("wrong password");
  await login.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("That email and password don't match an account.")).toBeVisible();
  await login.getByLabel("Password").fill("a long enough password");
  await login.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/decks$/);
  await db.user.delete({ where: { email } });
});

test("The old owner's data can be claimed with the old site password", async ({ browser }) => {
  const owner = await db.user.create({ data: { email: "owner@local", settings: { create: { tradeShareToken: "e2e-share-token" } } } });
  const server = await startServer(3101, { APP_PASSWORD: "correct horse", AUTH_SECRET: E2E_AUTH_SECRET });
  const email = `claim-${Date.now()}@example.test`;
  try {
    const page = await (await browser.newContext({ baseURL: "http://localhost:3101" })).newPage();
    expect((await page.request.get("/share/trade/e2e-share-token")).status()).toBe(200); // share links stay public
    await page.goto("/register?next=%2Fsettings");
    const form = page.getByTestId("register-form");
    await form.getByLabel("Email").fill(email);
    await form.getByLabel("Password", { exact: true }).fill("claimer password");
    await form.getByLabel("Confirm password").fill("claimer password");
    await form.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    const claim = page.getByTestId("claim-form");
    await claim.getByLabel("Old site password").fill("wrong");
    await claim.getByRole("button", { name: /Move the existing data/ }).click();
    await expect(claim.getByText("That isn't the old site password.")).toBeVisible();
    await claim.getByLabel("Old site password").fill("correct horse");
    await claim.getByRole("button", { name: /Move the existing data/ }).click();
    await expect(page.getByTestId("claimed")).toBeVisible();
    await expect(page.getByTestId("claim-form")).toHaveCount(0);
    const claimed = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(claimed.email).toBe(email);
    expect(claimed.isAdmin).toBe(true);
    await expect(page.getByRole("button", { name: "Sync now" }).first()).toBeVisible();
  } finally {
    stop(server);
    await db.user.deleteMany({ where: { OR: [{ id: owner.id }, { email }] } });
  }
});

test("A production server with no session secret refuses to start", async () => {
  const child = spawn("sh", ["scripts/start-server.sh"], { cwd: ROOT, env: { ...process.env, DATABASE_URL: E2E_DB_URL, AUTH_SECRET: "", APP_PASSWORD: "", NODE_ENV: "production" } });
  let out = "";
  child.stdout?.on("data", (d) => (out += d));
  child.stderr?.on("data", (d) => (out += d));
  const code = await new Promise<number | null>((r) => child.on("exit", r));
  expect(code).not.toBe(0);
  expect(out).toContain("AUTH_SECRET is not set");
});
