import { describe, expect, it } from "bun:test";

import {
  computeStreaks,
  lastNDaysKeys,
  summarizeCaloriesWindow,
  summarizeWeightTrend,
} from "./progress";

// 2026-12-14T15:00:00 IST (09:30 UTC)
const NOW = Date.UTC(2026, 11, 14, 9, 30, 0);

describe("lastNDaysKeys", () => {
  it("returns N IST keys ending today", () => {
    const keys = lastNDaysKeys(7, NOW);
    expect(keys).toHaveLength(7);
    expect(keys[0]).toBe("2026-12-08");
    expect(keys[6]).toBe("2026-12-14");
  });
});

describe("summarizeCaloriesWindow", () => {
  it("aggregates multiple meals per day and averages only logged days", () => {
    const summary = summarizeCaloriesWindow(
      [
        {
          date_key: "2026-12-14",
          calories: 500,
          protein_g: 20,
          carbs_g: 60,
          fat_g: 15,
          fiber_g: 8,
        },
        {
          date_key: "2026-12-14",
          calories: 700,
          protein_g: 30,
          carbs_g: 80,
          fat_g: 25,
          fiber_g: 10,
        },
        {
          date_key: "2026-12-12",
          calories: 1800,
          protein_g: 70,
          carbs_g: 200,
          fat_g: 50,
          fiber_g: 22,
        },
        {
          // Outside 7-day window — ignored.
          date_key: "2026-12-01",
          calories: 2500,
          protein_g: 90,
          carbs_g: 300,
          fat_g: 80,
          fiber_g: 30,
        },
      ],
      7,
      NOW,
    );

    expect(summary.loggedDays).toBe(2);
    expect(summary.totalMeals).toBe(3);
    expect(summary.averageCalories).toBe(1500);
    expect(summary.averageMacros).toEqual({
      protein_g: 60,
      carbs_g: 170,
      fat_g: 45,
    });
    expect(summary.series[6].calories).toBe(1200);
    expect(summary.series[6].mealCount).toBe(2);
  });

  it("returns null averages when nothing was logged", () => {
    const empty = summarizeCaloriesWindow([], 30, NOW);
    expect(empty.loggedDays).toBe(0);
    expect(empty.averageCalories).toBeNull();
    expect(empty.averageMacros).toBeNull();
    expect(empty.series).toHaveLength(30);
  });
});

describe("computeStreaks", () => {
  it("counts consecutive days including today", () => {
    const streak = computeStreaks(
      ["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-14"],
      NOW,
    );
    expect(streak).toEqual({ current: 3, longest: 3, loggedToday: true });
  });

  it("keeps streak alive through yesterday before today's first meal", () => {
    const streak = computeStreaks(["2026-12-12", "2026-12-13"], NOW);
    expect(streak).toEqual({ current: 2, longest: 2, loggedToday: false });
  });

  it("resets current streak to zero when yesterday was missed", () => {
    const streak = computeStreaks(
      ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-12"],
      NOW,
    );
    expect(streak).toEqual({ current: 0, longest: 3, loggedToday: false });
  });
});

describe("summarizeWeightTrend", () => {
  it("sorts entries chronologically and computes change and goal delta", () => {
    const trend = summarizeWeightTrend(
      [
        { date_key: "2026-12-14", weight_kg: 71.4, logged_at: 200 },
        { date_key: "2026-12-01", weight_kg: 73.0, logged_at: 100 },
      ],
      68,
    );
    expect(trend.startKg).toBe(73.0);
    expect(trend.latestKg).toBe(71.4);
    expect(trend.changeKg).toBe(-1.6);
    expect(trend.remainingKg).toBe(3.4);
    expect(trend.points[0].dateKey).toBe("2026-12-01");
  });
});
