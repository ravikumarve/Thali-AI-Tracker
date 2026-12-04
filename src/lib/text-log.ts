/**
 * Thali AI — Hinglish text logging (Phase 4).
 *
 * Turns "2 roti, 1 katori dal tadka aur ek plate chawal" into priced plate
 * items using the food catalogue. No AI call, no network, no React: this is a
 * deterministic parser so the user can log a meal offline and for free.
 *
 * Rules, in order:
 *  1. Split on commas, semicolons, newlines, "+", "&", "aur" and "and".
 *  2. Read a leading quantity: digits, decimals, fractions ("1/2") or the
 *     Hinglish numerals people actually type (ek, do, dedh, dhai, sawa …).
 *  3. Read an optional unit word (katori, roti, plate, glass, piece …),
 *     tolerating plurals and common spellings.
 *  4. Match the rest against a dish name or alias (exact first, then the
 *     longest contained alias).
 *  5. Compute grams from the dish's own default portion when the unit matches,
 *     otherwise from the generic per-unit weights below.
 *
 * Anything that cannot be matched is returned in `unmatched` so the UI can
 * offer a manual add instead of silently dropping food.
 */

import { normalizeDishName } from "./reference-check";
import {
  SCAN_LIMITS,
  clampNumber,
  sanitizeText,
  type PortionUnit,
  type ScanItem,
} from "./scan";

export interface CatalogueFood {
  slug: string;
  name: string;
  local_name?: string | null;
  aliases: string[];
  category: string;
  dish_class: "vegan" | "vegetarian" | "eggetarian" | "non_vegetarian";
  jain_friendly: boolean;
  per_100g: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  default_portion: { value: number; unit: PortionUnit; grams: number };
  kcal_range?: { min: number; max: number } | null;
  source: string;
}

/**
 * Generic grams for one unit, used when the sentence names a different unit
 * from the dish's own default ("1 plate dal" for a katori-based row). These
 * are deliberately ordinary Indian serving sizes, not exact measures.
 */
export const GRAMS_PER_UNIT: Record<PortionUnit, number> = {
  katori: 150,
  roti: 35,
  ladle: 50,
  plate: 400,
  glass: 250,
  piece: 50,
  bowl: 200,
  cup: 150,
  tbsp: 15,
  tsp: 5,
  gram: 1,
  ml: 1,
  serving: 100,
};

const UNIT_WORDS: Record<string, PortionUnit> = {
  katori: "katori",
  katoris: "katori",
  ktori: "katori",
  bowl: "bowl",
  bowls: "bowl",
  roti: "roti",
  rotis: "roti",
  rotli: "roti",
  chapati: "roti",
  chapatis: "roti",
  chapatti: "roti",
  phulka: "roti",
  paratha: "piece",
  parathas: "piece",
  parantha: "piece",
  naan: "piece",
  naans: "piece",
  plate: "plate",
  plates: "plate",
  thali: "plate",
  thalis: "plate",
  glass: "glass",
  glasses: "glass",
  cup: "cup",
  cups: "cup",
  piece: "piece",
  pieces: "piece",
  pc: "piece",
  pcs: "piece",
  ladle: "ladle",
  ladles: "ladle",
  tbsp: "tbsp",
  tsp: "tsp",
  gram: "gram",
  grams: "gram",
  gms: "gram",
  gm: "gram",
  g: "gram",
  ml: "ml",
  serving: "serving",
  servings: "serving",
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  eak: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  tin: 3,
  four: 4,
  char: 4,
  chaar: 4,
  five: 5,
  paanch: 5,
  panch: 5,
  six: 6,
  chhe: 6,
  che: 6,
  chah: 6,
  seven: 7,
  saat: 7,
  sat: 7,
  eight: 8,
  aath: 8,
  ath: 8,
  nine: 9,
  nau: 9,
  ten: 10,
  das: 10,
  half: 0.5,
  aadha: 0.5,
  adha: 0.5,
  ardha: 0.5,
  dedh: 1.5,
  dhed: 1.5,
  dhai: 2.5,
  dhaai: 2.5,
  sawa: 1.25,
  sava: 1.25,
};

const SPLIT_PATTERN = /\s*(?:,|;|\+|&|\n|\baur\b|\band\b|\bke saath\b|\bwith\b)\s*/gi;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function parseQuantityToken(token: string): number | null {
  const cleaned = token.toLowerCase().replace(/[^0-9./a-z]/g, "");
  if (!cleaned) return null;

  if (NUMBER_WORDS[cleaned] !== undefined) return NUMBER_WORDS[cleaned];

  const fraction = cleaned.match(/^(\d+)\/(\d+)$/);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    if (denominator > 0) return numerator / denominator;
    return null;
  }

  const numeric = Number(cleaned);
  if (Number.isFinite(numeric)) return numeric;
  return null;
}

export interface ParsedLogItem extends ScanItem {
  catalogue_slug: string;
  category: string;
}

export interface ParsedLog {
  items: ParsedLogItem[];
  /** Segments we could not match to a catalogue dish. */
  unmatched: string[];
  /** Number of non-empty segments the sentence was split into. */
  segments: number;
}

/* ------------------------------------------------------------------ *
 * Catalogue index
 * ------------------------------------------------------------------ */

interface MatchIndex {
  exact: Map<string, CatalogueFood>;
  entries: { key: string; food: CatalogueFood }[];
}

export function buildFoodIndex(foods: CatalogueFood[]): MatchIndex {
  const exact = new Map<string, CatalogueFood>();
  const entries: { key: string; food: CatalogueFood }[] = [];

  for (const food of foods) {
    const keys = [food.name, food.local_name ?? "", ...food.aliases]
      .map(normalizeDishName)
      .filter((key) => key.length >= 2);

    for (const key of new Set(keys)) {
      if (!exact.has(key)) exact.set(key, food);
      entries.push({ key, food });
    }
  }

  // Longest keys first so "dal makhani" wins over "dal".
  entries.sort((a, b) => b.key.length - a.key.length);
  return { exact, entries };
}

export function matchFood(
  name: string,
  foods: CatalogueFood[],
  index?: MatchIndex,
): CatalogueFood | null {
  const target = normalizeDishName(name);
  if (!target) return null;
  const lookup = index ?? buildFoodIndex(foods);

  const direct = lookup.exact.get(target);
  if (direct) return direct;

  for (const entry of lookup.entries) {
    if (
      entry.key.length >= 4 &&
      (target.includes(entry.key) || entry.key.includes(target))
    ) {
      return entry.food;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Portion → macros
 * ------------------------------------------------------------------ */

/** Grams for `quantity` of `unit` on this dish. */
export function gramsForPortion(
  food: CatalogueFood,
  quantity: number,
  unit: PortionUnit,
): number {
  const qty =
    unit === "gram" || unit === "ml"
      ? clampNumber(quantity, 1, 2000)
      : clampNumber(quantity, 0.25, 20);
  if (unit === "gram" || unit === "ml") return Math.round(qty);
  if (unit === food.default_portion.unit) {
    return Math.round(food.default_portion.grams * qty);
  }
  return Math.round(GRAMS_PER_UNIT[unit] * qty);
}

/**
 * Builds a plate item from a catalogue row. Macros scale linearly from the
 * per-100 g values, which is what the reference checks and the rest of the
 * app already expect. Confidence is high because the user named the dish.
 */
export function logItemFromFood(
  food: CatalogueFood,
  quantity = 1,
  unit: PortionUnit = food.default_portion.unit,
): ParsedLogItem {
  const qty =
    unit === "gram" || unit === "ml"
      ? clampNumber(quantity, 1, 2000)
      : clampNumber(quantity, 0.25, 20);
  const grams = gramsForPortion(food, qty, unit);
  const factor = grams / 100;

  return {
    name: sanitizeText(food.name, 64),
    local_name: food.local_name ? sanitizeText(food.local_name, 64) : null,
    portion_value: round1(qty),
    portion_unit: unit,
    grams,
    calories: Math.round(
      clampNumber(
        food.per_100g.calories * factor,
        SCAN_LIMITS.caloriesPerItem.min,
        SCAN_LIMITS.caloriesPerItem.max,
      ),
    ),
    protein_g: round1(
      clampNumber(
        food.per_100g.protein_g * factor,
        0,
        SCAN_LIMITS.macroGrams.max,
      ),
    ),
    carbs_g: round1(
      clampNumber(food.per_100g.carbs_g * factor, 0, SCAN_LIMITS.macroGrams.max),
    ),
    fat_g: round1(
      clampNumber(food.per_100g.fat_g * factor, 0, SCAN_LIMITS.macroGrams.max),
    ),
    fiber_g: round1(
      clampNumber(
        food.per_100g.fiber_g * factor,
        0,
        SCAN_LIMITS.fiberGrams.max,
      ),
    ),
    confidence: 0.9,
    flagged: false,
    reference_note: null,
    diet_flag: null,
    catalogue_slug: food.slug,
    category: food.category,
  };
}

/* ------------------------------------------------------------------ *
 * The parser
 * ------------------------------------------------------------------ */

function parseSegment(
  segment: string,
  index: MatchIndex,
  foods: CatalogueFood[],
): { item: ParsedLogItem | null; unmatched: string | null } {
  const cleaned = sanitizeText(segment, 120);
  if (!cleaned) return { item: null, unmatched: null };

  let tokens = cleaned.split(/\s+/).filter(Boolean);
  let quantity: number | null = null;
  let unit: PortionUnit | null = null;

  if (tokens.length > 1) {
    const qty = parseQuantityToken(tokens[0]);
    if (qty !== null) {
      quantity = qty;
      tokens = tokens.slice(1);
    }
  }

  if (tokens.length > 1) {
    const candidate = UNIT_WORDS[tokens[0].toLowerCase()];
    if (candidate) {
      unit = candidate;
      tokens = tokens.slice(1);
    }
  }

  const name = tokens.join(" ").trim();
  const food = matchFood(name, foods, index);
  if (!food) return { item: null, unmatched: cleaned };

  const resolvedUnit = unit ?? food.default_portion.unit;
  const resolvedQty = quantity ?? 1;
  return {
    item: logItemFromFood(food, resolvedQty, resolvedUnit),
    unmatched: null,
  };
}

/**
 * Parses a whole sentence. Deterministic and side-effect free; the same input
 * and catalogue always produce the same plate.
 */
export function parseMealText(
  text: string,
  foods: CatalogueFood[],
): ParsedLog {
  const index = buildFoodIndex(foods);
  const segments = text
    .split(SPLIT_PATTERN)
    .map((segment) => segment.trim())
    .filter(Boolean);

  const items: ParsedLogItem[] = [];
  const unmatched: string[] = [];

  for (const segment of segments) {
    const { item, unmatched: miss } = parseSegment(segment, index, foods);
    if (item) items.push(item);
    else if (miss) unmatched.push(miss);
  }

  return { items, unmatched, segments: segments.length };
}

/** A quick manual entry when the catalogue has no match (kcal known by user). */
export function quickManualItem(
  name: string,
  calories: number,
  protein = 0,
  carbs = 0,
  fat = 0,
): ParsedLogItem {
  return {
    name: sanitizeText(name, 64) || "Manual entry",
    local_name: null,
    portion_value: 1,
    portion_unit: "serving",
    grams: 100,
    calories: Math.round(
      clampNumber(calories, SCAN_LIMITS.caloriesPerItem.min, 2500),
    ),
    protein_g: round1(clampNumber(protein, 0, SCAN_LIMITS.macroGrams.max)),
    carbs_g: round1(clampNumber(carbs, 0, SCAN_LIMITS.macroGrams.max)),
    fat_g: round1(clampNumber(fat, 0, SCAN_LIMITS.macroGrams.max)),
    fiber_g: 0,
    confidence: 1,
    flagged: false,
    reference_note: null,
    diet_flag: null,
    catalogue_slug: "manual",
    category: "manual",
  };
}
