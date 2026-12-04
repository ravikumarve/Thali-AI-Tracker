import { describe, expect, it } from "bun:test";

import {
  FREE_SCANS_PER_DAY,
  SCANS_PER_HOUR,
  canScan,
  countSuccessfulScansToday,
  isRateLimited,
  istDateKey,
  nextIstMidnight,
  quotaState,
  scanCacheKey,
} from "./quota";

describe("IST day boundary", () => {
  it("rolls over at 18:30 UTC", () => {
    expect(istDateKey(Date.UTC(2026, 9, 24, 18, 29, 59))).toBe("2026-10-24");
    expect(istDateKey(Date.UTC(2026, 9, 24, 18, 30, 0))).toBe("2026-10-25");
  });

  it("formats IST dates at the start of the IST day", () => {
    expect(istDateKey(Date.UTC(2026, 9, 23, 18, 30, 0))).toBe("2026-10-24");
  });

  it("resets at the next IST midnight, not UTC midnight", () => {
    const now = Date.UTC(2026, 9, 24, 10, 0, 0); // 15:30 IST
    const reset = nextIstMidnight(now);
    expect(new Date(reset).toISOString()).toBe("2026-10-24T18:30:00.000Z");
    expect(reset).toBeGreaterThan(now);
    // The reset is always 24h after the previous one.
    expect(nextIstMidnight(reset)).toBe(reset + 24 * 60 * 60 * 1000);
  });
});

describe("counting scans", () => {
  const today = "2026-10-24";

  it("counts only successful scans from today", () => {
    const rows = [
      { status: "success", date_key: today },
      { status: "failed", date_key: today },
      { status: "rejected", date_key: today },
      { status: "success", date_key: "2026-10-23" },
      { status: "success", date_key: today },
    ];
    expect(countSuccessfulScansToday(rows, today)).toBe(2);
  });

  it("does not count cached hits because they never log usage", () => {
    // A cache hit returns before any scans_usage row is written.
    const cachedHitRows: { status: string; date_key: string }[] = [];
    expect(countSuccessfulScansToday(cachedHitRows, today)).toBe(0);
  });
});

describe("quotaState", () => {
  const now = Date.UTC(2026, 9, 24, 10, 0, 0);

  it("gives free accounts three scans a day", () => {
    const state = quotaState({ used: 1, isPro: false, now });
    expect(state.limit).toBe(FREE_SCANS_PER_DAY);
    expect(state.remaining).toBe(2);
    expect(state.unlimited).toBe(false);
    expect(canScan(state)).toBe(true);
    expect(state.date_key).toBe("2026-10-24");
  });

  it("blocks the fourth scan for free accounts", () => {
    const state = quotaState({ used: 3, isPro: false, now });
    expect(state.remaining).toBe(0);
    expect(canScan(state)).toBe(false);
  });

  it("never goes negative if usage overshoots", () => {
    const state = quotaState({ used: 9, isPro: false, now });
    expect(state.remaining).toBe(0);
  });

  it("lets Pro bypass the limit", () => {
    const state = quotaState({ used: 12, isPro: true, now });
    expect(state.unlimited).toBe(true);
    expect(canScan(state)).toBe(true);
  });

  it("rounds odd stored counts safely", () => {
    const state = quotaState({ used: Number.NaN, isPro: false, now });
    expect(state.used).toBe(0);
    expect(state.remaining).toBe(FREE_SCANS_PER_DAY);
  });
});

describe("hourly rate limit", () => {
  const now = Date.UTC(2026, 9, 24, 10, 0, 0);

  it("allows a normal day of scanning", () => {
    expect(isRateLimited([now - 5000, now - 60_000], now)).toBe(false);
  });

  it("blocks a burst above the hourly allowance", () => {
    const burst = Array.from({ length: SCANS_PER_HOUR }, () => now - 1000);
    expect(isRateLimited(burst, now)).toBe(true);
  });

  it("ignores attempts older than an hour", () => {
    const old = Array.from({ length: SCANS_PER_HOUR }, () => now - 61 * 60 * 1000);
    expect(isRateLimited(old, now)).toBe(false);
  });
});

describe("scanCacheKey", () => {
  const hash = "a".repeat(64);

  it("is stable for the same photo, diet and context", () => {
    expect(scanCacheKey(hash, "vegetarian", "restaurant")).toBe(
      scanCacheKey(hash, "vegetarian", "restaurant"),
    );
  });

  it("separates diet types and contexts", () => {
    expect(scanCacheKey(hash, "vegetarian", "street")).not.toBe(
      scanCacheKey(hash, "non_vegetarian", "street"),
    );
    expect(scanCacheKey(hash, "vegetarian", "street")).not.toBe(
      scanCacheKey(hash, "vegetarian", "home_cooked"),
    );
  });
});
