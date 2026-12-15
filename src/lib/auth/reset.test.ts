import { describe, expect, it } from "vitest";
import { hashToken, siteUrl } from "./reset";

describe("siteUrl", () => {
  it("prefers APP_URL, then the Fly app's address, never the request", () => {
    expect(siteUrl({ APP_URL: "https://niwarift.example/", FLY_APP_NAME: "x" })).toBe("https://niwarift.example");
    expect(siteUrl({ FLY_APP_NAME: "rift-ledger-sun" })).toBe("https://rift-ledger-sun.fly.dev");
    expect(siteUrl({ PORT: "3123" })).toBe("http://localhost:3123");
  });
});

describe("hashToken", () => {
  it("is stable and doesn't reveal the token", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toContain("abc");
    expect(hashToken("abc")).toHaveLength(64);
  });
});
