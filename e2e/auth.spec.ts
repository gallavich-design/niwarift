// Sign-in gate. Runs on prisma/e2e.db like the other specs.
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { db, E2E_DB_URL } from "./helpers";

test.describe.configure({ mode: "serial" });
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

test("Sign-in gate: password required, share links stay public, no password → refuses to serve", async ({ browser }) => {
  const owner = await db.user.findUniqueOrThrow({ where: { email: "owner@local" } });
  await db.settings.update({ where: { userId: owner.id }, data: { tradeShareToken: "e2e-share-token" } });

  const locked = await startServer(3101, { APP_PASSWORD: "correct horse", AUTH_SECRET: "e2e-secret" });
  const open = await startServer(3102, {});
  try {
    const page = await (await browser.newContext({ baseURL: "http://localhost:3101" })).newPage();
    await page.goto("/decks?x=1");
    await expect(page).toHaveURL(/\/login\?next=%2Fdecks%3Fx%3D1$/);
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0); // no app chrome before sign-in

    expect((await page.request.get("/api/search?q=ab")).status()).toBe(401);
    const share = await page.request.get("/share/trade/e2e-share-token");
    expect(share.status()).toBe(200);
    expect(await share.text()).toContain("Haves &amp; wants");
    expect((await page.request.get("/manifest.webmanifest")).ok()).toBeTruthy();

    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That password isn't right.")).toBeVisible();
    await page.getByLabel("Password").fill("correct horse");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/decks\?x=1$/);
    expect((await page.request.get("/api/search?q=ab")).ok()).toBeTruthy();
    const cookie = (await page.context().cookies()).find((c) => c.name === "rl_session")!;
    expect(cookie.httpOnly).toBe(true);

    await page.goto("/settings#account");
    await page.getByRole("button", { name: "Sign out on this device" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/trade");
    await expect(page).toHaveURL(/\/login\?next=%2Ftrade$/);

    // Production server with no password and no explicit opt-out: refuses, except public paths.
    const r = await fetch("http://localhost:3102/cards");
    expect(r.status).toBe(503);
    expect(await r.text()).toContain("Set APP_PASSWORD");
    expect((await fetch("http://localhost:3102/share/trade/e2e-share-token")).status).toBe(200);
  } finally {
    stop(locked);
    stop(open);
    await db.settings.update({ where: { userId: owner.id }, data: { tradeShareToken: null } }); // leave sharing off for later specs
  }
});
