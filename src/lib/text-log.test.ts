import { describe, expect, test } from "bun:test";
import {
  logItemFromFood,
  matchFood,
  parseMealText,
  parseQuantityToken,
  type CatalogueFood,
} from "./text-log";

const roti: CatalogueFood = {
  slug: "roti",
  name: "Roti",
  local_name: "Roti",
  aliases: ["chapati", "phulka"],
  category: "bread",
  dish_class: "vegetarian",
  jain_friendly: true,
  per_100g: { calories: 300, protein_g: 9, carbs_g: 52, fat_g: 6, fiber_g: 8 },
  default_portion: { value: 1, unit: "roti", grams: 35 },
  source: "test",
};

const dal: CatalogueFood = {
  slug: "dal-tadka",
  name: "Dal Tadka",
  local_name: "Dal",
  aliases: ["daal", "dal fry", "dal"],
  category: "dal",
  dish_class: "vegetarian",
  jain_friendly: false,
  per_100g: { calories: 110, protein_g: 5, carbs_g: 15, fat_g: 4, fiber_g: 4 },
  default_portion: { value: 1, unit: "katori", grams: 150 },
  source: "test",
};

const rice: CatalogueFood = {
  slug: "plain-rice",
  name: "Plain Rice",
  local_name: "Chawal",
  aliases: ["rice", "bhaat", "chawal"],
  category: "rice",
  dish_class: "vegan",
  jain_friendly: true,
  per_100g: { calories: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3, fiber_g: 0.4 },
  default_portion: { value: 1, unit: "katori", grams: 150 },
  source: "test",
};

const foods = [roti, dal, rice];

describe("Hinglish quantities", () => {
  test("reads digits, fractions and Hinglish numerals", () => {
    expect(parseQuantityToken("2")).toBe(2);
    expect(parseQuantityToken("1.5")).toBe(1.5);
    expect(parseQuantityToken("1/2")).toBe(0.5);
    expect(parseQuantityToken("ek")).toBe(1);
    expect(parseQuantityToken("do")).toBe(2);
    expect(parseQuantityToken("dedh")).toBe(1.5);
    expect(parseQuantityToken("dhai")).toBe(2.5);
    expect(parseQuantityToken("half")).toBe(0.5);
    expect(parseQuantityToken("roti")).toBeNull();
  });
});

describe("catalogue matching", () => {
  test("matches names and aliases", () => {
    expect(matchFood("dal", foods)?.slug).toBe("dal-tadka");
    expect(matchFood("daal", foods)?.slug).toBe("dal-tadka");
    expect(matchFood("chawal", foods)?.slug).toBe("plain-rice");
    expect(matchFood("chapati", foods)?.slug).toBe("roti");
  });

  test("prefers the longest contained alias", () => {
    expect(matchFood("dal fry", foods)?.name).toBe("Dal Tadka");
    expect(matchFood("ghar ki daal", foods)?.slug).toBe("dal-tadka");
  });

  test("returns null for unknown dishes", () => {
    expect(matchFood("sushi platter", foods)).toBeNull();
  });
});

describe("meal parsing", () => {
  test("parses a comma-separated Hinglish sentence", () => {
    const parsed = parseMealText("2 roti, 1 katori dal tadka, 1 katori chawal", foods);
    expect(parsed.segments).toBe(3);
    expect(parsed.items).toHaveLength(3);
    expect(parsed.items[0].name).toBe("Roti");
    expect(parsed.items[0].portion_value).toBe(2);
    expect(parsed.items[0].grams).toBe(70);
    expect(parsed.items[0].calories).toBe(210);
    expect(parsed.items[1].name).toBe("Dal Tadka");
    expect(parsed.items[1].calories).toBe(165);
    expect(parsed.items[2].name).toBe("Plain Rice");
    expect(parsed.unmatched).toHaveLength(0);
  });

  test("splits on aur / and / + and newlines", () => {
    expect(parseMealText("ek roti aur half katori dal", foods).items).toHaveLength(2);
    expect(parseMealText("roti + rice", foods).items).toHaveLength(2);
    expect(parseMealText("roti\nrice", foods).items).toHaveLength(2);
  });

  test("defaults to one of the dish's own portion", () => {
    const parsed = parseMealText("dal", foods);
    expect(parsed.items[0].portion_value).toBe(1);
    expect(parsed.items[0].portion_unit).toBe("katori");
    expect(parsed.items[0].grams).toBe(150);
  });

  test("uses a generic unit weight when the sentence names another unit", () => {
    const parsed = parseMealText("1 plate dal", foods);
    expect(parsed.items[0].portion_unit).toBe("plate");
    expect(parsed.items[0].grams).toBe(400);
    expect(parsed.items[0].calories).toBe(440);
  });

  test("grams and ml are absolute", () => {
    const grams = parseMealText("200 gram dal", foods).items[0];
    expect(grams.grams).toBe(200);
    const ml = parseMealText("100 ml dal", foods).items[0];
    expect(ml.grams).toBe(100);
  });

  test("reports unknown food instead of dropping it silently", () => {
    const parsed = parseMealText("2 roti, sushi platter", foods);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.unmatched).toEqual(["sushi platter"]);
  });

  test("empty text yields an empty plate", () => {
    expect(parseMealText("   ", foods)).toEqual({
      items: [],
      unmatched: [],
      segments: 0,
    });
  });
});

describe("catalogue item math", () => {
  test("scales macros from per-100 g values", () => {
    const item = logItemFromFood(dal, 1, "katori");
    expect(item.grams).toBe(150);
    expect(item.calories).toBe(165);
    expect(item.protein_g).toBe(7.5);
    expect(item.carbs_g).toBe(22.5);
    expect(item.fat_g).toBe(6);
    expect(item.fiber_g).toBe(6);
  });

  test("half a katori halves every number", () => {
    const item = logItemFromFood(dal, 0.5, "katori");
    expect(item.grams).toBe(75);
    expect(item.calories).toBe(83);
  });

  test("caps an implausible quantity instead of trusting it", () => {
    const item = logItemFromFood(roti, 1000, "roti");
    expect(item.portion_value).toBe(20);
    expect(item.grams).toBe(700);
  });
});
