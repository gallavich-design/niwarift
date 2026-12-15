import { describe, expect, it, vi } from "vitest";
import { bumpPriceData, cached } from "./cache";

describe("price cache", () => {
  it("computes once, then again after a sync", async () => {
    const f = vi.fn(async () => 42);
    expect(await cached("t1", f)).toBe(42);
    expect(await cached("t1", f)).toBe(42);
    expect(f).toHaveBeenCalledTimes(1);
    bumpPriceData();
    await cached("t1", f);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("shares one computation between callers and forgets failures", async () => {
    const f = vi.fn(async () => 1);
    await Promise.all([cached("t2", f), cached("t2", f)]);
    expect(f).toHaveBeenCalledTimes(1);
    const bad = vi.fn(async () => { throw new Error("x"); });
    await expect(cached("t3", bad)).rejects.toThrow();
    await Promise.resolve();
    await expect(cached("t3", bad)).rejects.toThrow();
    expect(bad).toHaveBeenCalledTimes(2);
  });
  it("expires after the time limit", async () => {
    const f = vi.fn(async () => 1);
    await cached("t4", f, 0);
    await new Promise((r) => setTimeout(r, 2));
    await cached("t4", f, 0);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
