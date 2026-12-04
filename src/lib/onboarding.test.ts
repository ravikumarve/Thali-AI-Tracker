import { describe, expect, it } from "bun:test";

import { GAIN_PACE_OPTIONS, paceOptionsFor, resumeStepIndex, stepsForGoal } from "./onboarding";
import { DEFAULT_PACE_BY_GOAL, dailyAdjustmentFor } from "./nutrition";

describe("stepsForGoal", () => {
  it("never asks for a target weight when building muscle", () => {
    expect(stepsForGoal("gain")).not.toContain("target");
    expect(stepsForGoal("gain")).toContain("pace");
    expect(stepsForGoal("gain")).toHaveLength(7);
  });

  it("keeps the target step for weight loss", () => {
    expect(stepsForGoal("lose")).toContain("target");
    expect(stepsForGoal("lose")).toHaveLength(8);
  });

  it("keeps maintenance short and pace-free", () => {
    expect(stepsForGoal("maintain")).toHaveLength(6);
    expect(stepsForGoal("maintain")).not.toContain("pace");
  });

  it("has a fixed total per goal", () => {
    // The header shows "Step x of N" — N must not change mid-flow.
    for (const goal of ["lose", "maintain", "gain"] as const) {
      const steps = stepsForGoal(goal);
      expect(new Set(steps).size).toBe(steps.length);
    }
  });
});

describe("pace options", () => {
  it("offers lean gain (default) and a capped faster option", () => {
    const options = paceOptionsFor("gain");
    expect(options.map((option) => option.kgPerWeek)).toEqual([0.25, 0.4]);
    expect(options[0].value).toBe("gentle");
    expect(options[0].label).toBe("Lean gain");
    expect(options[1].label).toBe("Faster");
    expect(options.some((option) => option.kgPerWeek === 0.5)).toBe(false);
    expect(GAIN_PACE_OPTIONS[1].badge).toBe("Maximum");
  });

  it("keeps the loss paces unchanged", () => {
    expect(paceOptionsFor("lose").map((option) => option.kgPerWeek)).toEqual([
      0.25, 0.5,
    ]);
  });

  it("defaults to lean gain and shows the matching surplus", () => {
    expect(DEFAULT_PACE_BY_GOAL.gain).toBe("gentle");
    expect(DEFAULT_PACE_BY_GOAL.lose).toBe("steady");
    expect(dailyAdjustmentFor("gain", 0.25)).toBe(275);
    expect(dailyAdjustmentFor("gain", 0.4)).toBe(440);
  });
});

describe("resumeStepIndex", () => {
  it("does not resume at a target step for muscle building", () => {
    const index = resumeStepIndex({
      goal: "gain",
      sex: "male",
      age: 30,
      height_cm: 175,
      weight_kg: 70,
      activity_level: "light",
      diet_type: "non_vegetarian",
      onboarding_step: 6,
    });
    const steps = stepsForGoal("gain");
    // Everything up to diet is answered, so the next stop is pace.
    expect(steps[index]).toBe("pace");
  });
});
