/**
 * Diet post-filter for AI scan results.
 *
 * The prompt already asks the model to respect the user's diet, but a model can
 * still name chicken in a "veg" thali. Rather than trusting it, every item is
 * checked against a keyword list here and flagged with the matched word. The
 * user then keeps or removes the item — the app never silently deletes food
 * from someone's plate, and it never claims a diet is "enforced".
 *
 * Word-boundary matching keeps "Eggplant and Potato Curry" from reading as egg.
 */

import type { DietType } from "./nutrition";

export const DIET_FLAG_QUESTION = "This looks non-vegetarian, keep or remove?";

const NON_VEG_TERMS = [
  "chicken",
  "mutton",
  "goat",
  "lamb",
  "keema",
  "kheema",
  "beef",
  "pork",
  "bacon",
  "ham",
  "sausage",
  "salami",
  "pepperoni",
  "fish",
  "prawn",
  "prawns",
  "shrimp",
  "crab",
  "lobster",
  "squid",
  "calamari",
  "tuna",
  "salmon",
  "mackerel",
  "anchovy",
  "gelatin",
  "gelatine",
] as const;

const EGG_TERMS = [
  "egg",
  "eggs",
  "omelette",
  "omelet",
  "anda",
  "ande",
  "bhurji",
  "mayonnaise",
  "mayo",
] as const;

const DAIRY_TERMS = [
  "paneer",
  "curd",
  "dahi",
  "yogurt",
  "yoghurt",
  "ghee",
  "butter",
  "makkhan",
  "cream",
  "malai",
  "milk",
  "lassi",
  "chaas",
  "buttermilk",
  "cheese",
  "khoya",
  "mawa",
  "raita",
  "kheer",
  "shrikhand",
  "ice cream",
] as const;

const JAIN_ROOT_TERMS = [
  "onion",
  "onions",
  "pyaz",
  "garlic",
  "lehsun",
  "lasan",
  "potato",
  "potatoes",
  "aloo",
  "alu",
  "carrot",
  "beetroot",
  "radish",
  "mooli",
  "turnip",
  "spring onion",
] as const;

/** Everything a vegetarian would not eat, plus eggs. */
const VEGETARIAN_BLOCKED = [...NON_VEG_TERMS, ...EGG_TERMS];
const VEGAN_BLOCKED = [...VEGETARIAN_BLOCKED, ...DAIRY_TERMS];
const JAIN_BLOCKED = [...VEGETARIAN_BLOCKED, ...JAIN_ROOT_TERMS];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesTerm(haystack: string, term: string): boolean {
  // Plural-tolerant whole-word match: "eggs" matches "egg", "eggplant" does not.
  const pattern = new RegExp(`\\b${escapeRegExp(term)}(?:s|es)?\\b`, "i");
  return pattern.test(haystack);
}

function blockedTermsFor(dietType: DietType): readonly string[] {
  switch (dietType) {
    case "vegetarian":
      return VEGETARIAN_BLOCKED;
    case "vegan":
      return VEGAN_BLOCKED;
    case "jain":
      return JAIN_BLOCKED;
    case "eggetarian":
      return NON_VEG_TERMS;
    case "non_vegetarian":
    default:
      return [];
  }
}

/**
 * The first blocked word found in the dish name, or null. Returns the keyword
 * itself so the UI can say which word tripped the check.
 */
export function dietFlagForItem(
  item: { name: string; local_name?: string | null },
  dietType: DietType,
): string | null {
  const terms = blockedTermsFor(dietType);
  if (terms.length === 0) return null;
  const haystack = `${item.name} ${item.local_name ?? ""}`.toLowerCase();
  for (const term of terms) {
    if (matchesTerm(haystack, term)) return term;
  }
  return null;
}

/** Adds `diet_flag` to every item without mutating the input. */
export function applyDietFlags<T extends { name: string; local_name?: string | null }>(
  items: T[],
  dietType: DietType,
): (T & { diet_flag: string | null })[] {
  return items.map((item) => ({
    ...item,
    diet_flag: dietFlagForItem(item, dietType),
  }));
}
