/**
 * Thali AI — Phase 5 progress, streak and trend calculations.
 *
 * Pure helpers (no Convex/React imports) using IST day keys so the server,
 * UI and unit tests agree across device timezones.
 */

import { formatDateKey } from "./meals";
import { IST_OFFSET_MINUTES, istDateKey } from "./quota";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface MealSummaryInput {
  date_key: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export interface DayCalorieSummary {
  dateKey: string;
  label: string;
  shortLabel: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  mealCount: number;
}

export interface CalorieWindowSummary {
  series: DayCalorieSummary[];
  loggedDays: number;
  totalMeals: number;
  averageCalories: number | null;
  averageMacros: {
    protein_g: number;
    carbs_g: number;
    fat_g: number;
  } | null;
}

export interface StreakSummary {
  current: number;
  longest: number;
  loggedToday: boolean;
}

export interface WeightLogInput {
  date_key: string;
  weight_kg: number;
  logged_at: number;
  note?: string;
}

export interface WeightTrendSummary {
  points: {
    dateKey: string;
    label: string;
    weightKg: number;
    loggedAt: number;
    note?: string;
  }[];
  latestKg: number | null;
  startKg: number | null;
  changeKg: number | null;
  remainingKg: number | null;
}

function dayEpochFromKey(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

/** Short weekday letter ("M", "T", ...) for an IST YYYY-MM-DD key. */
function shortWeekdayForKey(dateKey: string): string {
  const epoch = dayEpochFromKey(dateKey);
  if (epoch === null) return dateKey;
  return new Date(epoch).toLocaleDateString("en-IN", {
    weekday: "narrow",
    timeZone: "UTC",
  });
}

/** Last `days` IST date keys ordered oldest → today. */
export function lastNDaysKeys(days: number, now: number = Date.now()): string[] {
  const count = Math.max(1, Math.floor(days));
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(istDateKey(now - offset * DAY_MS));
  }
  return keys;
}

/** Aggregates meals into a dense N-day IST series and logged-day averages. */
export function summarizeCaloriesWindow(
  meals: MealSummaryInput[],
  days: number,
  now: number = Date.now(),
): CalorieWindowSummary {
  const keys = lastNDaysKeys(days, now);
  const byDay = new Map<string, DayCalorieSummary>();

  for (const dateKey of keys) {
    byDay.set(dateKey, {
      dateKey,
      label: formatDateKey(dateKey),
      shortLabel: shortWeekdayForKey(dateKey),
      calories: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      fiber_g: 0,
      mealCount: 0,
    });
  }

  for (const meal of meals) {
    const bucket = byDay.get(meal.date_key);
    if (!bucket) continue;
    bucket.calories += meal.calories;
    bucket.protein_g += meal.protein_g;
    bucket.carbs_g += meal.carbs_g;
    bucket.fat_g += meal.fat_g;
    bucket.fiber_g += meal.fiber_g;
    bucket.mealCount += 1;
  }

  const series = keys.map((key) => {
    const row = byDay.get(key)!;
    return {
      ...row,
      calories: Math.round(row.calories),
      protein_g: Math.round(row.protein_g),
      carbs_g: Math.round(row.carbs_g),
      fat_g: Math.round(row.fat_g),
      fiber_g: Math.round(row.fiber_g),
    };
  });

  const activeDays = series.filter((day) => day.mealCount > 0);
  const loggedDays = activeDays.length;
  const totalMeals = activeDays.reduce((sum, day) => sum + day.mealCount, 0);

  if (loggedDays === 0) {
    return {
      series,
      loggedDays: 0,
      totalMeals: 0,
      averageCalories: null,
      averageMacros: null,
    };
  }

  const sumKcal = activeDays.reduce((sum, day) => sum + day.calories, 0);
  const sumProtein = activeDays.reduce((sum, day) => sum + day.protein_g, 0);
  const sumCarbs = activeDays.reduce((sum, day) => sum + day.carbs_g, 0);
  const sumFat = activeDays.reduce((sum, day) => sum + day.fat_g, 0);

  return {
    series,
    loggedDays,
    totalMeals,
    averageCalories: Math.round(sumKcal / loggedDays),
    averageMacros: {
      protein_g: Math.round(sumProtein / loggedDays),
      carbs_g: Math.round(sumCarbs / loggedDays),
      fat_g: Math.round(sumFat / loggedDays),
    },
  };
}

/**
 * Consecutive IST days with at least one meal logged.
 * If today has no meals yet, the streak stays alive through yesterday so
 * morning check-ins don't drop to zero before breakfast.
 */
export function computeStreaks(
  dateKeys: Iterable<string>,
  now: number = Date.now(),
): StreakSummary {
  const uniqueDays = new Set<number>();
  for (const key of dateKeys) {
    const epoch = dayEpochFromKey(key);
    if (epoch !== null) uniqueDays.add(Math.floor(epoch / DAY_MS));
  }

  const todayEpoch = dayEpochFromKey(istDateKey(now));
  const todayDay = todayEpoch !== null ? Math.floor(todayEpoch / DAY_MS) : 0;
  const loggedToday = uniqueDays.has(todayDay);

  let current = 0;
  let cursor = loggedToday ? todayDay : todayDay - 1;
  while (uniqueDays.has(cursor)) {
    current += 1;
    cursor -= 1;
  }

  const sorted = Array.from(uniqueDays).sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const day of sorted) {
    run = prev !== null && day === prev + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = day;
  }

  return { current, longest, loggedToday };
}

/** Sorts weigh-ins oldest → newest and computes change and goal delta. */
export function summarizeWeightTrend(
  logs: WeightLogInput[],
  targetWeightKg?: number | null,
): WeightTrendSummary {
  if (logs.length === 0) {
    return {
      points: [],
      latestKg: null,
      startKg: null,
      changeKg: null,
      remainingKg: null,
    };
  }

  const sorted = [...logs].sort(
    (a, b) => a.date_key.localeCompare(b.date_key) || a.logged_at - b.logged_at,
  );
  const points = sorted.map((entry) => ({
    dateKey: entry.date_key,
    label: formatDateKey(entry.date_key),
    weightKg: Math.round(entry.weight_kg * 10) / 10,
    loggedAt: entry.logged_at,
    note: entry.note,
  }));

  const startKg = points[0].weightKg;
  const latestKg = points[points.length - 1].weightKg;
  const changeKg = Math.round((latestKg - startKg) * 10) / 10;
  const remainingKg =
    targetWeightKg !== undefined && targetWeightKg !== null
      ? Math.round((latestKg - targetWeightKg) * 10) / 10
      : null;

  return { points, latestKg, startKg, changeKg, remainingKg };
}

/** Shifts an IST YYYY-MM-DD key back by `offsetDays` (utility for queries). */
export function istDateKeyDaysAgo(
  offsetDays: number,
  now: number = Date.now(),
): string {
  // Keep reference aligned to IST_OFFSET_MINUTES via istDateKey.
  void IST_OFFSET_MINUTES;
  return istDateKey(now - Math.max(0, offsetDays) * DAY_MS);
}
