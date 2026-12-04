/**
 * Thali AI — portion maths and Fix-it chips.
 *
 * One documented file owns every adjustment the result screen can make, so
 * the numbers a chip applies are reviewable in a single place and unit
 * tested. Nothing here talks to React or the server.
 *
 * Portions step in the unit people actually speak:
 *   katori / bowl / plate / ladle / glass / cup / serving → 0.5 steps
 *   roti / piece / tbsp / tsp                          → whole steps
 *   gram                                               → 10 g steps
 *   ml                                                 → 25 ml steps
 */

import {
  SCAN_LIMITS,
  clampNumber,
  sumMacros,
  type PortionUnit,
  type ScanItem,
  type ScanResult,
} from "./scan";

export const PORTION_STEP: Record<PortionUnit, number> = {
  katori: 0.5,
  bowl: 0.5,
  plate: 0.5,
  ladle: 0.5,
  glass: 0.5,
  cup: 0.5,
  serving: 0.5,
  roti: 1,
  piece: 1,
  tbsp: 1,
  tsp: 1,
  gram: 10,
  ml: 25,
};

export const MAX_PORTION = 40;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Next portion in the item's own unit, never below one step. */
export function nextPortionValue(
  current: number,
  unit: PortionUnit,
  direction: 1 | -1,
): number {
  const step = PORTION_STEP[unit];
  const next = round1(current + step * direction);
  // Grams and millilitres are absolute weights, so 40 is not their ceiling.
  const max = unit === "gram" || unit === "ml" ? 2000 : MAX_PORTION;
  return clampNumber(next, step, max);
}

/**
 * Scales an item proportionally. Grams and every macro move together so a
 * bigger katori never leaves the calories behind.
 */
export function scaleItem(item: ScanItem, factor: number): ScanItem {
  if (!Number.isFinite(factor) || factor <= 0) return item;
  const grams = round1(
    clampNumber(
      item.grams * factor,
      SCAN_LIMITS.gramsPerItem.min,
      SCAN_LIMITS.gramsPerItem.max,
    ),
  );
  return {
    ...item,
    portion_value: round1(
      clampNumber(
        item.portion_value * factor,
        SCAN_LIMITS.portionValue.min,
        SCAN_LIMITS.portionValue.max,
      ),
    ),
    grams,
    calories: Math.round(
      clampNumber(
        item.calories * factor,
        SCAN_LIMITS.caloriesPerItem.min,
        SCAN_LIMITS.caloriesPerItem.max,
      ),
    ),
    protein_g: round1(
      clampNumber(item.protein_g * factor, 0, SCAN_LIMITS.macroGrams.max),
    ),
    carbs_g: round1(
      clampNumber(item.carbs_g * factor, 0, SCAN_LIMITS.macroGrams.max),
    ),
    fat_g: round1(
      clampNumber(item.fat_g * factor, 0, SCAN_LIMITS.macroGrams.max),
    ),
    fiber_g: round1(
      clampNumber(item.fiber_g * factor, 0, SCAN_LIMITS.fiberGrams.max),
    ),
  };
}

/** One tap of the portion stepper on a result item. */
export function stepItemPortion(item: ScanItem, direction: 1 | -1): ScanItem {
  const nextValue = nextPortionValue(item.portion_value, item.portion_unit, direction);
  if (nextValue === item.portion_value) return item;
  const factor = nextValue / item.portion_value;
  return { ...scaleItem(item, factor), portion_value: nextValue };
}

/* ------------------------------------------------------------------ *
 * Fix-it chips
 * ------------------------------------------------------------------ */

export type FixChipId =
  | "less_oil"
  | "extra_ghee"
  | "bigger_katori"
  | "smaller_katori";

export interface FixChip {
  id: FixChipId;
  label: string;
  /** What the chip changes, shown as helper text / tooltip. */
  hint: string;
}

export const FIX_CHIPS: FixChip[] = [
  {
    id: "less_oil",
    label: "Less oil",
    hint: "Cuts added fat by a quarter",
  },
  {
    id: "extra_ghee",
    label: "Extra ghee",
    hint: "Adds one teaspoon of ghee",
  },
  {
    id: "bigger_katori",
    label: "Bigger katori",
    hint: "Scales this dish up by 25%",
  },
  {
    id: "smaller_katori",
    label: "Smaller katori",
    hint: "Scales this dish down by 20%",
  },
];

/** 1 tsp of ghee: 5 g fat, ~45 kcal. */
export const GHEE_TSP = { fat_g: 5, calories: 45, grams: 5 } as const;

/**
 * Applies one chip to a single item. Chips are deliberately conservative:
 * they nudge an estimate, they never invent a new dish.
 */
export function applyFixChip(item: ScanItem, chip: FixChipId): ScanItem {
  switch (chip) {
    case "less_oil": {
      const removedFat = item.fat_g * 0.25;
      return {
        ...item,
        fat_g: round1(clampNumber(item.fat_g - removedFat, 0, SCAN_LIMITS.macroGrams.max)),
        calories: Math.max(
          SCAN_LIMITS.caloriesPerItem.min,
          Math.round(item.calories - removedFat * 9),
        ),
        grams: round1(Math.max(SCAN_LIMITS.gramsPerItem.min, item.grams * 0.97)),
      };
    }
    case "extra_ghee": {
      return {
        ...item,
        fat_g: round1(
          clampNumber(item.fat_g + GHEE_TSP.fat_g, 0, SCAN_LIMITS.macroGrams.max),
        ),
        calories: Math.round(
          clampNumber(
            item.calories + GHEE_TSP.calories,
            SCAN_LIMITS.caloriesPerItem.min,
            SCAN_LIMITS.caloriesPerItem.max,
          ),
        ),
        grams: round1(
          clampNumber(
            item.grams + GHEE_TSP.grams,
            SCAN_LIMITS.gramsPerItem.min,
            SCAN_LIMITS.gramsPerItem.max,
          ),
        ),
      };
    }
    case "bigger_katori":
      return scaleItem(item, 1.25);
    case "smaller_katori":
      return scaleItem(item, 0.8);
    default:
      return item;
  }
}

/* ------------------------------------------------------------------ *
 * Add / remove
 * ------------------------------------------------------------------ */

/** Plain curd, per katori (150 ml ≈ 100 g). Values per 100 g. */
export const CURD_ITEM: Omit<ScanItem, "flagged" | "reference_note" | "confidence"> = {
  name: "Curd",
  local_name: "Dahi",
  portion_value: 1,
  portion_unit: "katori",
  grams: 100,
  calories: 60,
  protein_g: 3.2,
  carbs_g: 4.7,
  fat_g: 3.3,
  fiber_g: 0,
};

/** "Add curd" chip: a common thali side that photos often miss. */
export function makeCurdItem(): ScanItem {
  return {
    ...CURD_ITEM,
    confidence: 1,
    flagged: false,
    reference_note: null,
  };
}

/** A blank row for "Add item" — the user fills in the dish and portion. */
export function makeBlankItem(): ScanItem {
  return {
    name: "",
    local_name: null,
    portion_value: 1,
    portion_unit: "katori",
    grams: 100,
    calories: SCAN_LIMITS.caloriesPerItem.min,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    fiber_g: 0,
    confidence: 1,
    flagged: false,
    reference_note: null,
  };
}

/** Rebuilds a result after the user edits items, keeping totals honest. */
export function withUpdatedItems(result: ScanResult, items: ScanItem[]): ScanResult {
  return { ...result, items, total: sumMacros(items) };
}
