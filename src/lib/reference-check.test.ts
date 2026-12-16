import { describe, expect, it } from "bun:test";

import {
  applyReferenceChecks,
  checkItemAgainstReference,
  findReferenceMatch,
  normalizeDishName,
  referenceCaloriesFor,
  type ReferenceFood,
} from "./reference-check";
import type { ScanItem } from "./scan";

const dalReference: ReferenceFood = {
  name: "Dal tadka",
  aliases: ["Dal", "Daal", "Dal fry"],
  per_100g: { calories: 95 },
  default_portion: { grams: 180 },
  kcal_range: { min: 150, max: 210 },
};

const paneerReference: ReferenceFood = {
  name: "Paneer butter masala",
  aliases: ["Paneer makhani", "Shahi paneer"],
  per_100g: { calories: 190 },
  kcal_range: null,
};

function item(overrides: Partial<ScanItem> = {}): ScanItem {
  return {
    name: "Dal tadka",
    local_name: "Dal",
    portion_value: 1,
    portion_unit: "katori",
    grams: 180,
    calories: 180,
    protein_g: 9,
    carbs_g: 24,
    fat_g: 5,
    fiber_g: 6,
    confidence: 0.9,
    flagged: false,
    reference_note: null,
    ...overrides,
  };
}

describe("findReferenceMatch", () => {
  it("normalises names before comparing", () => {
    expect(normalizeDishName("  Dal   TADKA! ")).toBe("dal tadka");
    expect(findReferenceMatch("Dal Tadka", [dalReference])).toBe(dalReference);
  });

  it("matches on Hinglish aliases", () => {
    expect(findReferenceMatch("Daal", [dalReference])).toBe(dalReference);
  });

  it("matches a longer dish name that contains an alias", () => {
    expect(findReferenceMatch("Dal tadka with ghee", [dalReference])).toBe(
      dalReference,
    );
  });

  it("returns nothing when the dish is unknown", () => {
    expect(findReferenceMatch("Vada pav", [dalReference])).toBeNull();
    expect(findReferenceMatch("", [dalReference])).toBeNull();
  });

  it("returns nothing when the table is still empty", () => {
    expect(findReferenceMatch("Dal tadka", [])).toBeNull();
  });
});

describe("referenceCaloriesFor", () => {
  it("scales the range midpoint by grams / default_portion.grams", () => {
    expect(referenceCaloriesFor(dalReference, 180)).toBe(180);
    expect(referenceCaloriesFor(dalReference, 360)).toBe(360);
  });

  it("scales the range midpoint for multi-portion items", () => {
    const bhatura: ReferenceFood = {
      name: "Bhatura",
      aliases: [],
      per_100g: { calories: 390 },
      default_portion: { grams: 80 },
      kcal_range: { min: 280, max: 344 },
    };
    expect(referenceCaloriesFor(bhatura, 160)).toBe(624);
  });

  it("falls back to per_100g when default_portion.grams is missing", () => {
    const withoutDefault: ReferenceFood = {
      name: "Dal tadka",
      aliases: [],
      per_100g: { calories: 95 },
      kcal_range: { min: 150, max: 210 },
    };
    expect(referenceCaloriesFor(withoutDefault, 200)).toBe(190);
  });

  it("scales per-100g calories to the portion when kcal_range is null", () => {
    expect(referenceCaloriesFor(paneerReference, 160)).toBeCloseTo(304, 5);
  });

  it("returns 0 when both default_portion and per_100g calories are missing", () => {
    const empty: ReferenceFood = {
      name: "Mystery",
      aliases: [],
      per_100g: { calories: 0 },
      kcal_range: { min: 150, max: 210 },
    };
    expect(referenceCaloriesFor(empty, 180)).toBe(0);
    expect(checkItemAgainstReference(item(), empty).flagged).toBe(false);
  });
});

describe("checkItemAgainstReference", () => {
  it("does not flag an estimate inside the 35% band", () => {
    // Expected 180 kcal, estimate 220 → 22% over.
    const check = checkItemAgainstReference(item({ calories: 220 }), dalReference);
    expect(check.flagged).toBe(false);
    expect(check.note).toBeNull();
    expect(check.deviation).toBeCloseTo(0.222, 3);
  });

  it("flags an estimate more than 35% above the reference", () => {
    const check = checkItemAgainstReference(item({ calories: 260 }), dalReference);
    expect(check.flagged).toBe(true);
    expect(check.note).toContain("180 kcal");
  });

  it("flags an estimate more than 35% below the reference", () => {
    const check = checkItemAgainstReference(item({ calories: 100 }), dalReference);
    expect(check.flagged).toBe(true);
    expect(check.deviation).toBeLessThan(-0.35);
  });

  it("ignores a reference row with no usable calories", () => {
    const empty: ReferenceFood = {
      name: "Mystery",
      aliases: [],
      per_100g: { calories: 0 },
      kcal_range: null,
    };
    const check = checkItemAgainstReference(item({ name: "Mystery" }), empty);
    expect(check.flagged).toBe(false);
    expect(check.note).toBeNull();
  });
});

describe("applyReferenceChecks", () => {
  it("flags only the items that match a reference row", () => {
    const items = [
      item({ calories: 400, name: "Dal tadka" }),
      item({ calories: 300, name: "Vada pav" }),
    ];
    const [dal, vada] = applyReferenceChecks(items, [dalReference]);

    expect(dal.flagged).toBe(true);
    expect(dal.reference_note).toContain("Reference suggests");
    expect(vada.flagged).toBe(false);
    expect(vada.reference_note).toBeNull();
  });

  it("leaves every item untouched while the table is empty", () => {
    const items = [item({ calories: 900 })];
    expect(applyReferenceChecks(items, [])).toEqual(items);
  });

  it("does not mutate the input items", () => {
    const items = [item({ calories: 900 })];
    const before = JSON.parse(JSON.stringify(items));
    applyReferenceChecks(items, [dalReference]);
    expect(items).toEqual(before);
  });
});
