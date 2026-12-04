import { describe, expect, it } from "bun:test";

import {
  DEFAULT_GLOBAL_DAILY_SCAN_CAP,
  DEFAULT_PRICE_IN_PER_M,
  DEFAULT_PRICE_OUT_PER_M,
  computeScanCostUsd,
  estimateCostFromText,
  formatUsd,
  globalBudgetState,
  resolveGlobalDailyCap,
  resolveTokenPrices,
} from "./scan-cost";
import { canScan, quotaState } from "./quota";

describe("resolveGlobalDailyCap", () => {
  it("falls back to the default when unset or unreadable", () => {
    expect(resolveGlobalDailyCap(undefined)).toBe(DEFAULT_GLOBAL_DAILY_SCAN_CAP);
    expect(resolveGlobalDailyCap("")).toBe(DEFAULT_GLOBAL_DAILY_SCAN_CAP);
    expect(resolveGlobalDailyCap("lots")).toBe(DEFAULT_GLOBAL_DAILY_SCAN_CAP);
    expect(resolveGlobalDailyCap("-5")).toBe(DEFAULT_GLOBAL_DAILY_SCAN_CAP);
  });

  it("accepts a configured ceiling, including 0 to switch scanning off", () => {
    expect(resolveGlobalDailyCap("500")).toBe(500);
    expect(resolveGlobalDailyCap(" 120 ")).toBe(120);
    expect(resolveGlobalDailyCap("250.7")).toBe(250);
    expect(resolveGlobalDailyCap("0")).toBe(0);
  });
});

describe("globalBudgetState", () => {
  it("reports remaining scans and exhausts exactly at the cap", () => {
    const below = globalBudgetState({ used: 3, cap: 5, dateKey: "2026-10-28" });
    expect(below.remaining).toBe(2);
    expect(below.exhausted).toBe(false);

    const at = globalBudgetState({ used: 5, cap: 5, dateKey: "2026-10-28" });
    expect(at.remaining).toBe(0);
    expect(at.exhausted).toBe(true);

    const over = globalBudgetState({ used: 9, cap: 5, dateKey: "2026-10-28" });
    expect(over.remaining).toBe(0);
    expect(over.exhausted).toBe(true);
  });

  it("treats a zero cap as exhausted and keeps numbers finite", () => {
    expect(
      globalBudgetState({ used: 0, cap: 0, dateKey: "2026-10-28" }).exhausted,
    ).toBe(true);
    const messy = globalBudgetState({
      used: Number.NaN,
      cap: Number.NaN,
      dateKey: "2026-10-28",
    });
    expect(messy.used).toBe(0);
    expect(messy.cap).toBe(0);
    expect(messy.exhausted).toBe(true);
  });
});

describe("token pricing", () => {
  it("reads env prices and keeps documented fallbacks per value", () => {
    expect(
      resolveTokenPrices({ PRICE_IN_PER_M: "0.1", PRICE_OUT_PER_M: "0.4" }),
    ).toEqual({ inputPerMillion: 0.1, outputPerMillion: 0.4 });

    expect(resolveTokenPrices({ PRICE_IN_PER_M: "oops" })).toEqual({
      inputPerMillion: DEFAULT_PRICE_IN_PER_M,
      outputPerMillion: DEFAULT_PRICE_OUT_PER_M,
    });

    expect(
      resolveTokenPrices({ PRICE_IN_PER_M: "", PRICE_OUT_PER_M: "1.25" })
        .outputPerMillion,
    ).toBe(1.25);
  });

  it("computes cost from real token counts, not hardcoded prices", () => {
    const prices = { inputPerMillion: 1, outputPerMillion: 4 };
    // 1,000 prompt tokens at $1/1M + 2,000 output tokens at $4/1M = $0.009.
    expect(
      computeScanCostUsd({ promptTokens: 1_000, outputTokens: 2_000, prices }),
    ).toBe(0.009);
  });

  it("returns null when the provider reported no usage", () => {
    const prices = { inputPerMillion: 1, outputPerMillion: 4 };
    expect(
      computeScanCostUsd({ promptTokens: null, outputTokens: 2_000, prices }),
    ).toBeNull();
    expect(
      computeScanCostUsd({
        promptTokens: Number.NaN,
        outputTokens: 10,
        prices,
      }),
    ).toBeNull();
  });

  it("can estimate from characters as a fallback", () => {
    const prices = { inputPerMillion: 1, outputPerMillion: 4 };
    // 400 chars → 100 prompt tokens, 800 chars → 200 output tokens.
    expect(
      estimateCostFromText({ inputChars: 400, outputChars: 800, prices }),
    ).toBe(0.0009);
  });

  it("formats small amounts for the admin table", () => {
    expect(formatUsd(0.0123)).toBe("$0.0123");
    expect(formatUsd(0.00001)).toBe("<$0.0001");
  });
});

describe("guest accounts", () => {
  const now = Date.UTC(2026, 9, 28, 6, 0, 0);

  it("cannot scan even with a Pro entitlement", () => {
    const guest = quotaState({ used: 0, isPro: true, now, isGuest: true });
    expect(guest.requires_email).toBe(true);
    expect(canScan(guest)).toBe(false);
  });

  it("keeps the normal counter for email accounts", () => {
    const member = quotaState({ used: 0, isPro: false, now });
    expect(member.requires_email).toBe(false);
    expect(canScan(member)).toBe(true);
  });
});
