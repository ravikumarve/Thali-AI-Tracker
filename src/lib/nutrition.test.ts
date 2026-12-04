import { describe, expect, it } from "bun:test";

import {
  MAX_GAIN_KG_PER_WEEK,
  MAX_LOSS_KG_PER_WEEK,
  bmi,
  calculatePlan,
  checkBody,
  clampGainPace,
  clampLossPace,
  dailyAdjustmentFor,
  paceKgPerWeekFor,
  type PlanInput,
} from "./nutrition";

const base: PlanInput = {
  sex: "female",
  age: 30,
  heightCm: 165,
  weightKg: 68,
  goal: "lose",
  activityLevel: "moderate",
  dietType: "vegetarian",
  pace: "steady",
  targetWeightKg: 60,
};

describe("calculatePlan", () => {
  it("builds a steady loss plan from Mifflin–St Jeor", () => {
    const result = calculatePlan(base);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { plan } = result;
    expect(plan.bmr).toBe(1400);
    expect(plan.tdee).toBe(2170);
    expect(plan.adjustment).toBe(-550);
    expect(plan.dailyCalories).toBe(1620);
    expect(plan.protein_g).toBe(82);
    expect(plan.proteinPerKg).toBe(1.2);
    expect(plan.fat_g).toBe(45);
    expect(plan.carbs_g).toBe(222);
    expect(plan.paceKgPerWeek).toBe(0.5);
    expect(plan.clampedToFloor).toBe(false);
    expect(plan.proteinNote).toContain("Vegetarian protein");
  });

  it("never drops a woman below the 1,200 kcal floor", () => {
    const result = calculatePlan({
      ...base,
      weightKg: 45,
      heightCm: 150,
      targetWeightKg: 43,
      activityLevel: "sedentary",
      dietType: "vegan",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.plan.dailyCalories).toBe(1200);
    expect(result.plan.clampedToFloor).toBe(true);
    expect(result.plan.floor).toBe(1200);
    expect(result.plan.protein_g).toBe(54);
    expect(result.plan.proteinPerKg).toBe(1.2);
    expect(result.plan.fat_g).toBe(33);
    expect(result.plan.carbs_g).toBe(172);
    expect(result.plan.proteinNote).toContain("Plant proteins");
  });

  it("never drops a man below the 1,500 kcal floor", () => {
    const result = calculatePlan({
      ...base,
      sex: "male",
      age: 35,
      heightCm: 178,
      weightKg: 90,
      targetWeightKg: 80,
      activityLevel: "sedentary",
      dietType: "non_vegetarian",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.plan.bmr).toBe(1843);
    expect(result.plan.tdee).toBe(2211);
    expect(result.plan.dailyCalories).toBe(1660);
    expect(result.plan.protein_g).toBe(108);
    expect(result.plan.carbs_g).toBe(204);
    expect(result.plan.floor).toBe(1500);
    expect(result.plan.clampedToFloor).toBe(false);
  });

  it("handles maintenance without a deficit or surplus", () => {
    const result = calculatePlan({
      ...base,
      sex: "male",
      age: 40,
      heightCm: 170,
      weightKg: 75,
      goal: "maintain",
      activityLevel: "moderate",
      dietType: "non_vegetarian",
      targetWeightKg: undefined,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.plan.adjustment).toBe(0);
    expect(result.plan.paceKgPerWeek).toBe(0);
    expect(result.plan.dailyCalories).toBe(2510);
    expect(result.plan.protein_g).toBe(75);
    expect(result.plan.proteinPerKg).toBe(1.0);
    expect(result.plan.fat_g).toBe(70);
    expect(result.plan.carbs_g).toBe(395);
    expect(result.plan.fiber_g).toBe(35);
  });

  it("adds a surplus when the goal is to build muscle", () => {
    const result = calculatePlan({
      ...base,
      sex: "male",
      age: 28,
      heightCm: 175,
      weightKg: 70,
      goal: "gain",
      activityLevel: "active",
      dietType: "non_vegetarian",
      pace: "gentle",
      targetWeightKg: 75,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.plan.adjustment).toBe(275);
    expect(result.plan.dailyCalories).toBe(3140);
    expect(result.plan.protein_g).toBe(112);
    expect(result.plan.proteinPerKg).toBe(1.6);
    expect(result.plan.paceKgPerWeek).toBe(0.25);
  });

  it("plans maintenance at about 2,200 kcal for a lightly active man", () => {
    const result = calculatePlan({
      sex: "male",
      age: 34,
      heightCm: 170,
      weightKg: 70,
      goal: "maintain",
      activityLevel: "light",
      dietType: "non_vegetarian",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.plan.bmr).toBe(1598);
    expect(result.plan.tdee).toBe(2197);
    expect(result.plan.dailyCalories).toBe(2200);
    expect(result.plan.adjustment).toBe(0);
    expect(result.plan.protein_g).toBe(70);
    expect(result.plan.proteinPerKg).toBe(1.0);
  });

  it("uses the protein defaults by goal", () => {
    const atSeventyKg = {
      sex: "male" as const,
      age: 34,
      heightCm: 170,
      weightKg: 70,
      activityLevel: "light" as const,
      dietType: "non_vegetarian" as const,
    };

    const maintain = calculatePlan({ ...atSeventyKg, goal: "maintain" });
    const lose = calculatePlan({
      ...atSeventyKg,
      goal: "lose",
      targetWeightKg: 65,
    });
    const gain = calculatePlan({
      ...atSeventyKg,
      goal: "gain",
      targetWeightKg: 75,
    });

    if (!maintain.ok || !lose.ok || !gain.ok) throw new Error("plan failed");

    expect(maintain.plan.proteinPerKg).toBe(1.0);
    expect(maintain.plan.protein_g).toBe(70);
    expect(lose.plan.proteinPerKg).toBe(1.2);
    expect(lose.plan.protein_g).toBe(84);
    expect(gain.plan.proteinPerKg).toBe(1.6);
    expect(gain.plan.protein_g).toBe(112);
  });

  it("blocks under-18 profiles with a friendly message", () => {
    const result = calculatePlan({ ...base, age: 17 });
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.reason).toBe("minor");
    expect(result.message).toContain("18");
  });

  it("rejects targets below a healthy BMI", () => {
    const result = calculatePlan({ ...base, targetWeightKg: 46 });
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.reason).toBe("unrealistic_target");
    expect(result.message).toContain("healthy body mass index");
  });

  it("rejects a target on the wrong side of the current weight", () => {
    const losingUp = calculatePlan({ ...base, targetWeightKg: 72 });
    expect(losingUp.ok).toBe(false);
    if (!losingUp.ok) expect(losingUp.reason).toBe("target_direction");

    const gainingDown = calculatePlan({
      ...base,
      goal: "gain",
      targetWeightKg: 62,
    });
    expect(gainingDown.ok).toBe(false);
    if (!gainingDown.ok) expect(gainingDown.reason).toBe("target_direction");
  });

  it("requires a finite target for weight-change goals", () => {
    const result = calculatePlan({ ...base, targetWeightKg: Number.NaN });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("missing_target");
  });

  it("caps loss pace at 0.75 kg per week", () => {
    expect(clampLossPace(1.2)).toBe(MAX_LOSS_KG_PER_WEEK);
    expect(clampLossPace(0.5)).toBe(0.5);
    expect(dailyAdjustmentFor("lose", 1.2)).toBe(-825);
    expect(dailyAdjustmentFor("maintain", 0.5)).toBe(0);
  });

  it("caps muscle gain at 0.4 kg a week (+440 kcal)", () => {
    expect(clampGainPace(1.2)).toBe(MAX_GAIN_KG_PER_WEEK);
    expect(clampGainPace(0.25)).toBe(0.25);
    expect(dailyAdjustmentFor("gain", 0.5)).toBe(440);
    expect(dailyAdjustmentFor("gain", 1.2)).toBe(440);
    expect(dailyAdjustmentFor("gain", 0.25)).toBe(275);
    // The same stored pace means different things by goal.
    expect(paceKgPerWeekFor("lose", "steady")).toBe(0.5);
    expect(paceKgPerWeekFor("gain", "steady")).toBe(0.4);
    expect(paceKgPerWeekFor("gain", "gentle")).toBe(0.25);
  });

  it("builds a lean-gain muscle plan without a target weight", () => {
    const result = calculatePlan({
      sex: "male",
      age: 34,
      heightCm: 170,
      weightKg: 75,
      goal: "gain",
      activityLevel: "sedentary",
      dietType: "non_vegetarian",
      pace: "gentle",
      // No targetWeightKg: building muscle never asks for one.
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.plan.paceKgPerWeek).toBe(0.25);
    expect(result.plan.adjustment).toBe(275);
    expect(result.plan.dailyCalories).toBe(2250);
    expect(result.plan.protein_g).toBe(120);
    expect(result.plan.proteinPerKg).toBe(1.6);
    expect(result.plan.targetWeightKg).toBeUndefined();
  });

  it("rejects 34 kg at 170 cm as a unit mistake", () => {
    const result = calculatePlan({
      ...base,
      weightKg: 34,
      heightCm: 170,
      targetWeightKg: 32,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("implausible_body");
    expect(result.message).toContain("right unit");
  });

  it("still plans for a low but plausible BMI (soft band)", () => {
    const soft = calculatePlan({
      sex: "female",
      age: 24,
      heightCm: 170,
      weightKg: 50,
      goal: "maintain",
      activityLevel: "light",
      dietType: "vegetarian",
    });
    expect(soft.ok).toBe(true);

    const blocked = checkBody({ heightCm: 170, weightKg: 42 });
    expect(blocked.level).toBe("block");

    const confirm = checkBody({ heightCm: 170, weightKg: 49 });
    expect(confirm.level).toBe("soft");
    expect(confirm.bmi).toBeCloseTo(17, 0);
  });
});

describe("bmi", () => {
  it("computes target BMI for guardrails", () => {
    expect(bmi(68, 165)).toBeCloseTo(24.98, 1);
    expect(bmi(46, 165)).toBeCloseTo(16.9, 1);
  });
});
