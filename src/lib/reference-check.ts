/**
 * Thali AI — reference checks against the Indian food table.
 *
 * `food_reference` ships empty in Phase 3; Phase 4 fills it with the
 * hand-written, rounded catalogue in food-seed.ts (estimates, not extracts from
 * IFCT/USDA). Nothing here invents a value: if a dish does not match a
 * reference row, the estimate is left untouched and no flag is raised.
 *
 * Match: normalised exact match on name or alias first, then a contained
 * alias ("dal tadka" ↔ "dal"). Compare: the estimate per portion against the
 * row's kcal range midpoint, or per-100g calories scaled to the portion.
 */

import type { ScanItem } from "./scan";
import { SCAN_LIMITS } from "./scan";

export interface ReferenceFood {
  name: string;
  aliases: string[];
  per_100g: { calories: number };
  default_portion?: { grams: number } | null;
  kcal_range?: { min: number; max: number } | null;
}

/** Lowercase, strip punctuation and collapse spaces: "Dal Tadka" → "dal tadka". */
export function normalizeDishName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findReferenceMatch(
  name: string,
  foods: ReferenceFood[],
): ReferenceFood | null {
  const target = normalizeDishName(name);
  if (!target) return null;

  for (const food of foods) {
    const candidates = [food.name, ...food.aliases].map(normalizeDishName);
    if (candidates.some((candidate) => candidate === target)) return food;
  }

  // Looser pass: a short alias inside a longer dish name ("dal tadka").
  for (const food of foods) {
    const candidates = [food.name, ...food.aliases].map(normalizeDishName);
    const hit = candidates.some(
      (candidate) =>
        candidate.length >= 4 &&
        (target.includes(candidate) || candidate.includes(target)),
    );
    if (hit) return food;
  }

  return null;
}

/**
 * Expected kcal for a portion: scales the default-portion `kcal_range` midpoint
 * by `grams / default_portion.grams`, falling back to `per_100g * grams / 100`.
 * Returns 0 (skipping the flag) when neither usable metric is present.
 */
export function referenceCaloriesFor(food: ReferenceFood, grams: number): number {
  if (!Number.isFinite(grams) || grams <= 0) return 0;
  const baseGrams = food.default_portion?.grams;
  if (food.kcal_range && baseGrams && baseGrams > 0) {
    const midpoint = (food.kcal_range.min + food.kcal_range.max) / 2;
    return (midpoint * grams) / baseGrams;
  }
  if (food.per_100g.calories > 0) {
    return (food.per_100g.calories * grams) / 100;
  }
  return 0;
}

export interface ReferenceCheck {
  flagged: boolean;
  expectedCalories: number;
  /** Signed relative deviation, e.g. 0.42 = 42% above the reference. */
  deviation: number;
  note: string | null;
}

export function checkItemAgainstReference(
  item: Pick<ScanItem, "calories" | "grams">,
  food: ReferenceFood,
): ReferenceCheck {
  const expectedCalories = referenceCaloriesFor(food, item.grams);
  if (!Number.isFinite(expectedCalories) || expectedCalories <= 0) {
    return { flagged: false, expectedCalories: 0, deviation: 0, note: null };
  }
  const deviation = (item.calories - expectedCalories) / expectedCalories;
  const flagged = Math.abs(deviation) > SCAN_LIMITS.referenceTolerance;

  return {
    flagged,
    expectedCalories: Math.round(expectedCalories),
    deviation,
    note: flagged
      ? `Reference suggests about ${Math.round(expectedCalories)} kcal for this portion.`
      : null,
  };
}

/** Applies every check, returning new item objects (never mutates). */
export function applyReferenceChecks(
  items: ScanItem[],
  foods: ReferenceFood[],
): ScanItem[] {
  if (foods.length === 0) return items;
  return items.map((item) => {
    const food = findReferenceMatch(item.name, foods);
    if (!food) return item;
    const check = checkItemAgainstReference(item, food);
    return {
      ...item,
      flagged: check.flagged,
      reference_note: check.note,
    };
  });
}
