import { describe, expect, it } from "bun:test";

import {
  FIX_CHIPS,
  applyFixChip,
  makeBlankItem,
  makeCurdItem,
  nextPortionValue,
  scaleItem,
  stepItemPortion,
  withUpdatedItems,
} from "./meal-adjustments";
import { EMPTY_TOTALS, type ScanItem } from "./scan";

const dal: ScanItem = {
  name: "Dal tadka",
  local_name: "Dal",
  portion_value: 1,
  portion_unit: "katori",
  grams: 180,
  calories: 200,
  protein_g: 10,
  carbs_g: 24,
  fat_g: 8,
  fiber_g: 6,
  confidence: 0.9,
  flagged: false,
  reference_note: null,
};

describe("scaleItem", () => {
  it("scales grams and every macro together", () => {
    const bigger = scaleItem(dal, 1.5);
    expect(bigger.portion_value).toBe(1.5);
    expect(bigger.grams).toBe(270);
    expect(bigger.calories).toBe(300);
    expect(bigger.protein_g).toBe(15);
    expect(bigger.fat_g).toBe(12);
    expect(bigger.fiber_g).toBe(9);
  });

  it("ignores nonsense factors", () => {
    expect(scaleItem(dal, 0)).toEqual(dal);
    expect(scaleItem(dal, Number.NaN)).toEqual(dal);
  });

  it("keeps a small plate above the calorie floor", () => {
    const tiny = scaleItem(dal, 0.001);
    expect(tiny.calories).toBeGreaterThanOrEqual(5);
    expect(tiny.grams).toBeGreaterThanOrEqual(1);
  });
});

describe("portion stepping", () => {
  it("steps katori in halves", () => {
    expect(nextPortionValue(1, "katori", 1)).toBe(1.5);
    expect(nextPortionValue(1.5, "katori", -1)).toBe(1);
  });

  it("steps roti in whole pieces", () => {
    const roti: ScanItem = {
      ...dal,
      name: "Roti",
      portion_unit: "roti",
      portion_value: 2,
      grams: 80,
      calories: 208,
    };
    const more = stepItemPortion(roti, 1);
    expect(more.portion_value).toBe(3);
    expect(more.grams).toBe(120);
    expect(more.calories).toBe(312);

    const fewer = stepItemPortion(roti, -1);
    expect(fewer.portion_value).toBe(1);
    expect(fewer.calories).toBe(104);
  });

  it("never steps below one unit", () => {
    expect(nextPortionValue(0.5, "katori", -1)).toBe(0.5);
    expect(nextPortionValue(1, "roti", -1)).toBe(1);
  });

  it("keeps macros proportional after a step", () => {
    const stepped = stepItemPortion(dal, 1);
    expect(stepped.calories / stepped.grams).toBeCloseTo(
      dal.calories / dal.grams,
      5,
    );
  });
});

describe("Fix-it chips", () => {
  it("exposes every documented chip", () => {
    expect(FIX_CHIPS.map((chip) => chip.id)).toEqual([
      "less_oil",
      "extra_ghee",
      "bigger_katori",
      "smaller_katori",
    ]);
  });

  it("less oil removes a quarter of the fat and its calories", () => {
    const lighter = applyFixChip(dal, "less_oil");
    expect(lighter.fat_g).toBe(6);
    // 2 g of fat removed → 18 kcal off.
    expect(lighter.calories).toBe(182);
    expect(lighter.grams).toBeLessThan(dal.grams);
    // Protein and carbs stay put: only added fat changed.
    expect(lighter.protein_g).toBe(dal.protein_g);
    expect(lighter.carbs_g).toBe(dal.carbs_g);
  });

  it("extra ghee adds one teaspoon of fat and its calories", () => {
    const richer = applyFixChip(dal, "extra_ghee");
    expect(richer.fat_g).toBe(13);
    expect(richer.calories).toBe(245);
    expect(richer.grams).toBe(185);
  });

  it("bigger and smaller katori scale the whole dish", () => {
    const bigger = applyFixChip(dal, "bigger_katori");
    expect(bigger.calories).toBe(250);
    expect(bigger.grams).toBe(225);

    const smaller = applyFixChip(dal, "smaller_katori");
    expect(smaller.calories).toBe(160);
    expect(smaller.grams).toBe(144);
  });

  it("does not mutate the original item", () => {
    const before = { ...dal };
    applyFixChip(dal, "less_oil");
    applyFixChip(dal, "bigger_katori");
    expect(dal).toEqual(before);
  });
});

describe("adding and removing items", () => {
  it("adds curd as a full-confidence katori", () => {
    const curd = makeCurdItem();
    expect(curd.name).toBe("Curd");
    expect(curd.portion_unit).toBe("katori");
    expect(curd.calories).toBe(60);
    expect(curd.confidence).toBe(1);
    expect(curd.flagged).toBe(false);
  });

  it("starts a manual item blank but saveable-looking", () => {
    const blank = makeBlankItem();
    expect(blank.name).toBe("");
    expect(blank.portion_value).toBe(1);
    expect(blank.calories).toBe(5);
  });

  it("recomputes totals after edits", () => {
    const result = withUpdatedItems(
      {
        items: [dal],
        total: { calories: 200, protein_g: 10, carbs_g: 24, fat_g: 8, fiber_g: 6 },
        notes: null,
        needs_clarification: false,
        clarification_reason: null,
      },
      [dal, makeCurdItem()],
    );
    expect(result.items).toHaveLength(2);
    expect(result.total.calories).toBe(260);
    expect(result.total.protein_g).toBe(13);

    const empty = withUpdatedItems(
      {
        items: [dal],
        total: EMPTY_TOTALS,
        notes: null,
        needs_clarification: false,
        clarification_reason: null,
      },
      [],
    );
    expect(empty.total.calories).toBe(0);
  });
});
