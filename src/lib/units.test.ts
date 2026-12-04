import { describe, expect, it } from "bun:test";

import {
  formatHeight,
  formatWeight,
  fromDisplayWeight,
  roundForInput,
  toDisplayWeight,
  typedWeightToKg,
  weightInputValue,
} from "./units";

describe("weight units", () => {
  it("keeps metric as the source of truth on a round trip", () => {
    const kg = 74.8;
    // What the imperial field shows, then what the metric field gets back.
    const shown = roundForInput(toDisplayWeight(kg, "imperial"));
    expect(shown).toBe(164.9);
    expect(fromDisplayWeight(shown, "imperial")).toBeCloseTo(kg, 1);
    // Metric is untouched by the switch.
    expect(weightInputValue(kg, "metric")).toBe("74.8");
  });

  it("is exact both ways before display rounding", () => {
    for (const kg of [35, 52.5, 68, 91.2, 180]) {
      expect(fromDisplayWeight(toDisplayWeight(kg, "imperial"), "imperial")).toBeCloseTo(
        kg,
        10,
      );
      expect(fromDisplayWeight(toDisplayWeight(kg, "metric"), "metric")).toBe(kg);
    }
  });

  it("labels the unit in formatted output", () => {
    expect(formatWeight(68, "metric")).toBe("68 kg");
    // Three-digit pounds are shown as a whole number.
    expect(formatWeight(68, "imperial")).toBe("150 lb");
    expect(formatWeight(52.5, "metric")).toBe("52.5 kg");
  });

  it("reads a typed value in the active unit", () => {
    expect(typedWeightToKg("75", "metric")).toBe(75);
    expect(typedWeightToKg("165.3", "imperial")).toBeCloseTo(74.98, 1);
    expect(Number.isNaN(typedWeightToKg("", "metric"))).toBe(true);
    expect(Number.isNaN(typedWeightToKg("abc", "imperial"))).toBe(true);
  });
});

describe("height units", () => {
  it("formats centimetres and feet/inches", () => {
    expect(formatHeight(170, "metric")).toBe("170 cm");
    expect(formatHeight(170, "imperial")).toBe("5 ft 7 in");
  });

  it("round trips a height through the feet/inches fields", () => {
    const cm = 165.4;
    const feet = Math.floor(cm / 2.54 / 12);
    const inches = roundForInput(cm / 2.54 - feet * 12);
    const back = (feet * 12 + inches) * 2.54;
    expect(back).toBeCloseTo(cm, 0);
  });
});
