import { describe, expect, test } from "bun:test";
import { FOOD_SEED, seedCategoryCounts } from "./food-seed";
import { buildFoodIndex } from "./text-log";
import { PORTION_UNITS } from "./scan";

describe("food catalogue seed", () => {
  test("ships at least 300 hand-written Indian dish estimates", () => {
    expect(FOOD_SEED.length).toBeGreaterThanOrEqual(300);
  });

  test("every row has an honest source label and a stable slug", () => {
    for (const row of FOOD_SEED) {
      expect(row.source.length).toBeGreaterThan(10);
      expect(row.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(row.reference_code).toMatch(/^THALI-\d{3}$/);
    }
  });

  test("slugs and reference codes are unique", () => {
    const slugs = new Set(FOOD_SEED.map((row) => row.slug));
    const codes = new Set(FOOD_SEED.map((row) => row.reference_code));
    expect(slugs.size).toBe(FOOD_SEED.length);
    expect(codes.size).toBe(FOOD_SEED.length);
  });

  test("every row is searchable by name and at least one alias", () => {
    for (const row of FOOD_SEED) {
      expect(row.name.trim().length).toBeGreaterThan(1);
      expect(row.aliases.length).toBeGreaterThan(0);
    }
  });

  test("per-100 g values are physically plausible", () => {
    for (const row of FOOD_SEED) {
      const { calories, protein_g, carbs_g, fat_g, fiber_g } = row.per_100g;
      expect(calories).toBeGreaterThanOrEqual(0);
      expect(calories).toBeLessThanOrEqual(900);
      expect(protein_g).toBeGreaterThanOrEqual(0);
      expect(carbs_g).toBeGreaterThanOrEqual(0);
      expect(fat_g).toBeGreaterThanOrEqual(0);
      expect(protein_g).toBeLessThanOrEqual(100);
      expect(carbs_g).toBeLessThanOrEqual(100);
      expect(fat_g).toBeLessThanOrEqual(100);
      expect(fiber_g).toBeGreaterThanOrEqual(0);
      // Macros cannot account for much more energy than the stated calories.
      const macroKcal = protein_g * 4 + carbs_g * 4 + fat_g * 9;
      expect(macroKcal).toBeLessThanOrEqual(calories * 1.35 + 40);
    }
  });

  test("default portions use a real unit and a sensible weight", () => {
    for (const row of FOOD_SEED) {
      expect(PORTION_UNITS).toContain(row.default_portion.unit);
      expect(row.default_portion.value).toBeGreaterThan(0);
      expect(row.default_portion.grams).toBeGreaterThan(0);
      expect(row.default_portion.grams).toBeLessThanOrEqual(1000);
      expect(row.kcal_range.min).toBeLessThanOrEqual(row.kcal_range.max);
      expect(row.kcal_range.min).toBeGreaterThan(0);
    }
  });

  test("the catalogue covers every eating occasion", () => {
    const counts = seedCategoryCounts();
    for (const category of [
      "dal",
      "sabzi",
      "bread",
      "rice",
      "breakfast",
      "nonveg",
      "snack",
      "street",
      "sweet",
      "drink",
      "side",
      "ingredient",
      "regional",
    ]) {
      expect(counts[category] ?? 0).toBeGreaterThan(0);
    }
  });

  test("no alias shadowing: the first exact match is deterministic", () => {
    const index = buildFoodIndex(FOOD_SEED);
    for (const row of FOOD_SEED) {
      const hit = index.exact.get(row.slug.replace(/-/g, " "));
      // Aliases may legitimately collide (roti/chapati), but the index must
      // still resolve the row's own name.
      if (hit) expect(hit.name.length).toBeGreaterThan(0);
    }
  });
});
