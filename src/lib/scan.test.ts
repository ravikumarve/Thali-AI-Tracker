import { describe, expect, it } from "bun:test";

import {
  SCAN_LIMITS,
  confidenceLabel,
  formatPortion,
  normalizePortionUnit,
  parseModelOutput,
  sanitizeText,
  sumMacros,
  type ScanItem,
} from "./scan";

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

const validReply = JSON.stringify({
  items: [
    {
      name: "Roti",
      local_name: "Rotli",
      portion_value: 2,
      portion_unit: "roti",
      grams: 80,
      calories: 208,
      protein_g: 5.6,
      carbs_g: 40,
      fat_g: 2.4,
      fiber_g: 4.8,
      confidence: 0.92,
    },
    {
      name: "Dal tadka",
      local_name: "Dal",
      portion_value: 1,
      portion_unit: "katori",
      grams: 180,
      calories: 182,
      protein_g: 9.1,
      carbs_g: 24,
      fat_g: 5.4,
      fiber_g: 6.2,
      confidence: 0.6,
    },
  ],
  total: { calories: 9999 },
  notes: "Home-style thali.",
  needs_clarification: false,
  clarification_reason: null,
});

describe("parseModelOutput", () => {
  it("parses a clean JSON reply and recomputes the total itself", () => {
    const parsed = parseModelOutput(validReply);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.result.items).toHaveLength(2);
    expect(parsed.result.items[0].name).toBe("Roti");
    expect(parsed.result.items[0].portion_unit).toBe("roti");
    // The model's bogus total is ignored: 208 + 182.
    expect(parsed.result.total.calories).toBe(390);
    expect(parsed.result.notes).toBe("Home-style thali.");
  });

  it("unwraps markdown fences and leading prose", () => {
    const parsed = parseModelOutput(
      "Here is the estimate:\n```json\n" + validReply + "\n```\nEnjoy!",
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.result.items).toHaveLength(2);
  });

  it("clamps impossible values instead of trusting the model", () => {
    const parsed = parseModelOutput(
      JSON.stringify({
        items: [
          {
            name: "Shahi paneer",
            portion_value: "1 katori",
            portion_unit: "bowl",
            grams: "5000",
            calories: "9000",
            protein_g: "-4",
            carbs_g: "12",
            fat_g: 3000,
            fiber_g: 5,
            confidence: 4.2,
          },
        ],
      }),
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const [dish] = parsed.result.items;
    expect(dish.portion_unit).toBe("bowl");
    expect(dish.grams).toBe(SCAN_LIMITS.gramsPerItem.max);
    expect(dish.calories).toBe(SCAN_LIMITS.caloriesPerItem.max);
    expect(dish.protein_g).toBe(0);
    expect(dish.fat_g).toBe(SCAN_LIMITS.macroGrams.max);
    expect(dish.confidence).toBe(1);
    // "1 katori" coerces to 1 and stays inside the portion range.
    expect(dish.portion_value).toBe(1);
  });

  it("drops nameless rows and caps the item count", () => {
    const many = Array.from({ length: 30 }, (_, index) => ({
      name: `Dish ${index + 1}`,
      grams: 100,
      calories: 150,
      confidence: 0.7,
    }));
    const parsed = parseModelOutput(
      JSON.stringify({ items: [{ name: "  " }, ...many] }),
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.result.items).toHaveLength(SCAN_LIMITS.maxItems);
    expect(parsed.result.items[0].name).toBe("Dish 1");
  });

  it("treats needs_clarification as a request to retake, not a meal", () => {
    const parsed = parseModelOutput(
      JSON.stringify({
        items: [{ name: "Dal", grams: 180, calories: 182 }],
        needs_clarification: true,
        clarification_reason: "The photo is too dark to read.",
      }),
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.result.items).toHaveLength(0);
    expect(parsed.result.needs_clarification).toBe(true);
    expect(parsed.result.clarification_reason).toBe(
      "The photo is too dark to read.",
    );
    expect(parsed.result.total.calories).toBe(0);
  });

  it("asks for a retake when no items come back", () => {
    const parsed = parseModelOutput(JSON.stringify({ items: [] }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.result.needs_clarification).toBe(true);
    expect(parsed.result.clarification_reason).toContain("could not read");
  });

  it("fails softly on malformed output", () => {
    for (const bad of ["", "not json at all", "{ items: ", '{"foo":"bar"}']) {
      const parsed = parseModelOutput(bad);
      expect(parsed.ok).toBe(false);
      if (parsed.ok) return;
      expect(parsed.code).toBe("MALFORMED");
      expect(parsed.message.length).toBeGreaterThan(10);
    }
  });

  it("strips control characters from dish names", () => {
    expect(sanitizeText("Dal\u0000 tadka\n", 64)).toBe("Dal tadka");
  });
});

describe("portion units", () => {
  it("folds model vocabulary into Indian units", () => {
    expect(normalizePortionUnit("chapati")).toBe("roti");
    expect(normalizePortionUnit("KATORI")).toBe("katori");
    expect(normalizePortionUnit("grams")).toBe("gram");
    expect(normalizePortionUnit(42)).toBe("katori");
    expect(normalizePortionUnit("small bowl")).toBe("katori");
  });

  it("formats portions the way people speak them", () => {
    expect(formatPortion(1.5, "katori")).toBe("1.5 katori");
    expect(formatPortion(2, "roti")).toBe("2 roti");
    expect(formatPortion(180, "gram")).toBe("180 g");
  });
});

describe("confidence labels", () => {
  it("maps confidence to High, Medium and Check", () => {
    expect(confidenceLabel({ confidence: 0.92, flagged: false })).toBe("High");
    expect(confidenceLabel({ confidence: 0.6, flagged: false })).toBe("Medium");
    expect(confidenceLabel({ confidence: 0.3, flagged: false })).toBe("Check");
  });

  it("always asks the user to check a flagged item", () => {
    expect(confidenceLabel({ confidence: 0.95, flagged: true })).toBe("Check");
  });
});

describe("sumMacros", () => {
  it("adds items and rounds the totals", () => {
    const totals = sumMacros([
      item({ calories: 100.4, protein_g: 4.2 }),
      item({ calories: 200.2, protein_g: 5.1 }),
    ]);
    expect(totals.calories).toBe(301);
    expect(totals.protein_g).toBe(9);
  });

  it("returns zeros for an empty plate", () => {
    expect(sumMacros([]).calories).toBe(0);
  });
});
