import { describe, expect, it } from "vitest";
import { createSession, cronAuthorized, safeEqual, safeNext, sessionSecret, verifySession } from "./session";
import { hashPassword, verifyPassword } from "./password";

describe("account session", () => {
  it("names its user and rejects tampering, expiry and other secrets", async () => {
    const now = Date.UTC(2026, 11, 15);
    const s = await createSession("user1", 3, "secret-a", now);
    expect(await verifySession(s.value, "secret-a", now + 1000)).toEqual({ userId: "user1", version: 3 });
    expect(await verifySession(s.value, "secret-b", now + 1000)).toBeNull();
    const [, , exp, sig] = s.value.split(".");
    expect(await verifySession(`user2.3.${exp}.${sig}`, "secret-a", now)).toBeNull(); // someone else's id
    expect(await verifySession(`user1.4.${exp}.${sig}`, "secret-a", now)).toBeNull(); // another version
    expect(await verifySession(`user1.3.${Number(exp) + 1}.${sig}`, "secret-a", now)).toBeNull(); // extended expiry
    expect(await verifySession(s.value, "secret-a", s.expires.getTime() + 1)).toBeNull(); // expired
    expect(await verifySession(undefined, "secret-a", now)).toBeNull();
    expect(await verifySession("garbage", "secret-a", now)).toBeNull();
  });

  it("signs with AUTH_SECRET, else the old password, and has no key on a bare production server", () => {
    expect(sessionSecret({ AUTH_SECRET: " s " })).toBe("s");
    expect(sessionSecret({ APP_PASSWORD: "pw" })).toBe("pw:pw");
    expect(sessionSecret({ NODE_ENV: "production" })).toBeNull();
    expect(sessionSecret({ NODE_ENV: "development" })).toBe("dev-only-secret");
  });

  it("only redirects within the app after logging in", () => {
    expect(safeNext("/decks/1?x=2")).toBe("/decks/1?x=2");
    expect(safeNext("//evil.example")).toBe("/dashboard");
    expect(safeNext("https://evil.example")).toBe("/dashboard");
    expect(safeNext("/login")).toBe("/dashboard");
    expect(safeNext("/register?next=/x")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });

  it("compares strings in full", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("passwords", () => {
  it("hash with a salt and verify only the right password", async () => {
    const a = await hashPassword("correct horse");
    const b = await hashPassword("correct horse");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse", a)).toBe(true);
    expect(await verifyPassword("correct horsE", a)).toBe(false);
    expect(await verifyPassword("x", null)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("cron endpoints", () => {
  it("need the bearer secret when set, and are closed on a production server without one", () => {
    expect(cronAuthorized("Bearer s3", { CRON_SECRET: "s3", NODE_ENV: "production" })).toBe(true);
    expect(cronAuthorized("Bearer nope", { CRON_SECRET: "s3", NODE_ENV: "production" })).toBe(false);
    expect(cronAuthorized(null, { NODE_ENV: "production" })).toBe(false);
    expect(cronAuthorized(null, { NODE_ENV: "development" })).toBe(true);
  });
});
