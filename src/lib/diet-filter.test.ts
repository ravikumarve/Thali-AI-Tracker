import { describe, expect, it } from "bun:test";

import { DIET_FLAG_QUESTION, applyDietFlags, dietFlagForItem } from "./diet-filter";

describe("dietFlagForItem", () => {
  it("flags chicken for a vegetarian", () => {
    expect(
      dietFlagForItem({ name: "Chicken Biryani" }, "vegetarian"),
    ).toBe("chicken");
  });

  it("flags meat for an eggetarian but allows eggs", () => {
    expect(dietFlagForItem({ name: "Mutton Curry" }, "eggetarian")).toBe(
      "mutton",
    );
    expect(dietFlagForItem({ name: "Egg Bhurji" }, "eggetarian")).toBeNull();
  });

  it("flags eggs and dairy for vegan", () => {
    expect(dietFlagForItem({ name: "Egg Curry" }, "vegan")).toBe("egg");
    expect(dietFlagForItem({ name: "Paneer Butter Masala" }, "vegan")).toBe(
      "paneer",
    );
    expect(dietFlagForItem({ name: "Ghee Rice" }, "vegan")).toBe("ghee");
  });

  it("leaves a plain vegetarian dish alone", () => {
    expect(dietFlagForItem({ name: "Yellow Dal Tadka" }, "vegetarian")).toBeNull();
    expect(dietFlagForItem({ name: "Roti" }, "jain")).toBeNull();
  });

  it("does not read eggplant as egg", () => {
    expect(
      dietFlagForItem({ name: "Eggplant and Potato Curry" }, "vegetarian"),
    ).toBeNull();
  });

  it("flags jain root vegetables", () => {
    expect(dietFlagForItem({ name: "Aloo Matar" }, "jain")).toBe("aloo");
    expect(dietFlagForItem({ name: "Garlic Naan" }, "jain")).toBe("garlic");
  });

  it("checks the local name too", () => {
    expect(dietFlagForItem({ name: "Curry", local_name: "Machli" }, "vegetarian")).toBeNull();
    expect(
      dietFlagForItem({ name: "Dry dish", local_name: "Chicken Chettinad" }, "vegetarian"),
    ).toBe("chicken");
  });

  it("never flags a non-vegetarian user", () => {
    expect(dietFlagForItem({ name: "Chicken Biryani" }, "non_vegetarian")).toBeNull();
  });

  it("exposes the keep-or-remove question", () => {
    expect(DIET_FLAG_QUESTION).toContain("keep or remove");
  });
});

describe("applyDietFlags", () => {
  it("adds a flag per item without mutating the input", () => {
    const items = [
      { name: "Paneer Tikka" },
      { name: "Chicken Tikka" },
    ];
    const flagged = applyDietFlags(items, "vegetarian");

    expect(flagged[0].diet_flag).toBeNull();
    expect(flagged[1].diet_flag).toBe("chicken");
    expect(items).toEqual([{ name: "Paneer Tikka" }, { name: "Chicken Tikka" }]);
  });
});
