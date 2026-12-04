/**
 * Thali AI nutrition engine — pure, deterministic and unit tested.
 *
 * No React, Convex or date dependencies live here so the same function can run
 * in onboarding, in Settings recalculations and on the server.
 *
 * Estimates only. Not medical advice.
 */

export const MIN_AGE = 18;
export const MAX_AGE = 100;
export const MIN_HEIGHT_CM = 120;
export const MAX_HEIGHT_CM = 230;
export const MIN_WEIGHT_KG = 35;
export const MAX_WEIGHT_KG = 300;

/**
 * Body-mass sanity band. Outside 15–60 the numbers are almost always a unit
 * mistake (pounds typed as kilograms, centimetres typed as inches), so we stop
 * and ask. Between 15–17 and 45–60 we only ask the user to confirm.
 */
export const MIN_BMI = 15;
export const MAX_BMI = 60;
export const SOFT_MIN_BMI = 17;
export const SOFT_MAX_BMI = 45;

export const UNIT_MISTAKE_MESSAGE =
  "That looks unusual. Did you enter it in the right unit?";

/**
 * Bumped whenever the maths or its defaults change. Stored plans carry this
 * string so Settings can spot a snapshot computed with older defaults.
 * v2: protein defaults set to 1.0 (maintain) / 1.6 (build) / 1.2 (lose) g/kg.
 * v3: body-mass sanity band, 35 kg minimum weight, and a capped 0.4 kg/week
 *     lean-gain maximum instead of 0.5.
 */
export const PLAN_VERSION = "mifflin_st_jeor_v3";

/** Protein grams per kg of body weight, by goal. */
export const PROTEIN_PER_KG = {
  maintain: 1.0,
  gain: 1.6,
  lose: 1.2,
} as const;

export const MIN_TARGET_BMI = 18.5;
export const KCAL_PER_KG = 7700;
export const MAX_LOSS_KG_PER_WEEK = 0.75;
/** Muscle gain is capped well below loss pace: more surplus is mostly fat. */
export const MAX_GAIN_KG_PER_WEEK = 0.4;

/** Safe daily calorie floors, never bypassed by a deficit. */
export const CALORIE_FLOORS = {
  female: 1200,
  male: 1500,
  other: 1200,
} as const;

export const PACE_KG_PER_WEEK = {
  gentle: 0.25,
  steady: 0.5,
} as const;

/** The same two pace slots mean different things when building muscle. */
export const GAIN_PACE_KG_PER_WEEK = {
  gentle: 0.25,
  steady: 0.4,
} as const;

export const DEFAULT_PACE_BY_GOAL = {
  lose: "steady",
  maintain: "gentle",
  gain: "gentle",
} as const satisfies Record<Goal, Pace>;

export const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.725,
} as const;

export type Sex = keyof typeof CALORIE_FLOORS;
export type Goal = "lose" | "maintain" | "gain";
export type ActivityLevel = keyof typeof ACTIVITY_MULTIPLIERS;
export type DietType =
  | "vegetarian"
  | "non_vegetarian"
  | "eggetarian"
  | "vegan"
  | "jain";
export type Pace = keyof typeof PACE_KG_PER_WEEK;

export interface PlanInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  goal: Goal;
  activityLevel: ActivityLevel;
  dietType: DietType;
  pace?: Pace;
  targetWeightKg?: number;
}

export interface NutritionPlan {
  dailyCalories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  bmr: number;
  tdee: number;
  maintenanceCalories: number;
  /** Signed kcal/day: negative for a deficit, positive for a surplus. */
  adjustment: number;
  paceKgPerWeek: number;
  proteinPerKg: number;
  targetWeightKg?: number;
  clampedToFloor: boolean;
  floor: number;
  proteinNote: string;
}

export type PlanBlockReason =
  | "minor"
  | "invalid_input"
  | "implausible_body"
  | "missing_target"
  | "unrealistic_target"
  | "target_direction";

export type PlanOutcome =
  | { ok: true; plan: NutritionPlan }
  | { ok: false; reason: PlanBlockReason; message: string };

export function bmi(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  if (heightM <= 0) return 0;
  return weightKg / (heightM * heightM);
}

/** Loss pace is capped at 0.75 kg/week, whatever the caller asks for. */
export function clampLossPace(kgPerWeek: number): number {
  if (!Number.isFinite(kgPerWeek) || kgPerWeek <= 0) return 0;
  return Math.min(kgPerWeek, MAX_LOSS_KG_PER_WEEK);
}

/** Gain pace is capped at 0.4 kg/week — beyond that the surplus is mostly fat. */
export function clampGainPace(kgPerWeek: number): number {
  if (!Number.isFinite(kgPerWeek) || kgPerWeek <= 0) return 0;
  return Math.min(kgPerWeek, MAX_GAIN_KG_PER_WEEK);
}

/** The kg/week a stored pace choice means for this goal. */
export function paceKgPerWeekFor(goal: Goal, pace: Pace | undefined): number {
  if (goal === "maintain") return 0;
  if (goal === "gain") {
    return clampGainPace(GAIN_PACE_KG_PER_WEEK[pace ?? "gentle"]);
  }
  return clampLossPace(PACE_KG_PER_WEEK[pace ?? "steady"]);
}

/** Pure energy maths: 1 kg of body mass ≈ 7,700 kcal. */
export function dailyAdjustmentFor(goal: Goal, paceKgPerWeek: number): number {
  if (goal === "maintain") return 0;
  const safePace =
    goal === "lose" ? clampLossPace(paceKgPerWeek) : clampGainPace(paceKgPerWeek);
  const kcal = Math.round((safePace * KCAL_PER_KG) / 7);
  return goal === "lose" ? -kcal : kcal;
}

export type BodySanityLevel = "ok" | "soft" | "block";

export interface BodySanity {
  level: BodySanityLevel;
  /** BMI for the entered pair, or 0 when it cannot be computed. */
  bmi: number;
  /** User-facing explanation for a soft or hard stop. */
  message: string | null;
}

/**
 * Unit-mistake guard shared by onboarding and Settings.
 *
 * Hard block: height outside 120–230 cm, weight outside 35–300 kg, or a BMI
 * outside 15–60. Soft confirm: BMI 15–17 or 45–60, where the numbers are
 * plausible but unusual enough to double-check.
 */
export function checkBody({
  heightCm,
  weightKg,
}: {
  heightCm: number;
  weightKg: number;
}): BodySanity {
  const heightOk =
    Number.isFinite(heightCm) &&
    heightCm >= MIN_HEIGHT_CM &&
    heightCm <= MAX_HEIGHT_CM;
  const weightOk =
    Number.isFinite(weightKg) &&
    weightKg >= MIN_WEIGHT_KG &&
    weightKg <= MAX_WEIGHT_KG;

  if (!heightOk || !weightOk) {
    return {
      level: "block",
      bmi: Number.isFinite(heightCm) && Number.isFinite(weightKg) ? bmi(weightKg, heightCm) : 0,
      message: `${UNIT_MISTAKE_MESSAGE} Height needs to be between ${MIN_HEIGHT_CM} and ${MAX_HEIGHT_CM} cm, and weight between ${MIN_WEIGHT_KG} and ${MAX_WEIGHT_KG} kg.`,
    };
  }

  const value = bmi(weightKg, heightCm);
  const rounded = Math.round(value * 10) / 10;

  if (value < MIN_BMI || value > MAX_BMI) {
    return {
      level: "block",
      bmi: rounded,
      message: `${UNIT_MISTAKE_MESSAGE} A body mass index of ${rounded} is outside the range we can plan for. Height and weight may have been swapped or entered in the wrong unit.`,
    };
  }

  if (value < SOFT_MIN_BMI) {
    return {
      level: "soft",
      bmi: rounded,
      message: `A body mass index of ${rounded} is on the low side. Please double-check your height and weight — you can still continue if these numbers are right.`,
    };
  }

  if (value > SOFT_MAX_BMI) {
    return {
      level: "soft",
      bmi: rounded,
      message: `A body mass index of ${rounded} is high. Please double-check your height and weight — you can still continue if these numbers are right.`,
    };
  }

  return { level: "ok", bmi: rounded, message: null };
}

function roundToTen(value: number): number {
  return Math.round(value / 10) * 10;
}

function proteinNoteFor(dietType: DietType): string {
  switch (dietType) {
    case "vegan":
      return "Plant proteins count: pair dal with rice, and add tofu, soya or peanuts so you cover all essential amino acids.";
    case "jain":
      return "Jain-friendly protein adds up: dal, rajma, chole, paneer, curd and soya — with no onion, garlic or root vegetables.";
    case "vegetarian":
    case "eggetarian":
      return "Vegetarian protein adds up — dal, rajma, chole, paneer, curd, eggs and soya are your strongest building blocks.";
    default:
      return "Spread protein across the day: eggs or curd at breakfast, dal or chicken at lunch, paneer or fish at dinner.";
  }
}

export function isValidProfileInput(input: PlanInput): boolean {
  return (
    Number.isFinite(input.age) &&
    input.age >= MIN_AGE &&
    input.age <= MAX_AGE &&
    Number.isFinite(input.heightCm) &&
    input.heightCm >= MIN_HEIGHT_CM &&
    input.heightCm <= MAX_HEIGHT_CM &&
    Number.isFinite(input.weightKg) &&
    input.weightKg >= MIN_WEIGHT_KG &&
    input.weightKg <= MAX_WEIGHT_KG
  );
}

/**
 * Mifflin–St Jeor BMR × activity = TDEE, then the goal's daily adjustment.
 * Every plan is clamped to a safe calorie floor.
 */
export function calculatePlan(input: PlanInput): PlanOutcome {
  if (!Number.isFinite(input.age) || input.age < MIN_AGE) {
    return {
      ok: false,
      reason: "minor",
      message:
        "Thali AI is built for adults 18 and over, so we can’t create a calorie plan for you just yet. Please come back when you’re 18 — we’ll be here.",
    };
  }

  if (!Number.isFinite(input.age) || input.age > MAX_AGE) {
    return {
      ok: false,
      reason: "invalid_input",
      message: "Please enter an age between 18 and 100 so we can build a safe plan.",
    };
  }

  // Height/weight/BMI first, so a unit mistake gets the unit question rather
  // than a generic "out of range".
  const body = checkBody({ heightCm: input.heightCm, weightKg: input.weightKg });
  if (body.level === "block") {
    return {
      ok: false,
      reason: "implausible_body",
      message: body.message ?? UNIT_MISTAKE_MESSAGE,
    };
  }

  if (!isValidProfileInput(input)) {
    return {
      ok: false,
      reason: "invalid_input",
      message:
        "Those height, weight or age numbers look outside the range we can plan for. Please check them and try again.",
    };
  }

  // Building muscle does not need a target weight: the pace is the goal.
  // Losing weight still does, because the target sets the direction.
  const goalNeedsTarget = input.goal === "lose";

  if (
    goalNeedsTarget &&
    (typeof input.targetWeightKg !== "number" ||
      !Number.isFinite(input.targetWeightKg))
  ) {
    return {
      ok: false,
      reason: "missing_target",
      message: "Add a target weight so we can set your pace safely.",
    };
  }

  if (
    typeof input.targetWeightKg === "number" &&
    Number.isFinite(input.targetWeightKg)
  ) {
    if (input.targetWeightKg < MIN_WEIGHT_KG || input.targetWeightKg > MAX_WEIGHT_KG) {
      return {
        ok: false,
        reason: "invalid_input",
        message:
          "That target weight looks outside the range we can plan for. Please choose a different goal.",
      };
    }

    const targetBmi = bmi(input.targetWeightKg, input.heightCm);
    if (targetBmi < MIN_TARGET_BMI) {
      return {
        ok: false,
        reason: "unrealistic_target",
        message:
          "That goal would sit below a healthy body mass index. Let’s aim for a slightly higher weight you can reach safely.",
      };
    }

    if (input.goal === "lose" && input.targetWeightKg >= input.weightKg) {
      return {
        ok: false,
        reason: "target_direction",
        message:
          "For a weight-loss plan, your target needs to be below your current weight. No pressure — you can adjust it any time.",
      };
    }

    if (input.goal === "gain" && input.targetWeightKg <= input.weightKg) {
      return {
        ok: false,
        reason: "target_direction",
        message:
          "For a muscle-building plan, your target needs to be above your current weight — or leave it blank.",
      };
    }
  }

  const bmrConstant =
    input.sex === "male" ? 5 : input.sex === "female" ? -161 : -78;
  const bmr =
    10 * input.weightKg +
    6.25 * input.heightCm -
    5 * input.age +
    bmrConstant;

  const tdee = bmr * ACTIVITY_MULTIPLIERS[input.activityLevel];
  const paceKgPerWeek = paceKgPerWeekFor(input.goal, input.pace);
  const adjustment = dailyAdjustmentFor(input.goal, paceKgPerWeek);

  const floor = CALORIE_FLOORS[input.sex];
  const rawCalories = tdee + adjustment;
  const clampedToFloor = rawCalories < floor;
  const dailyCalories = roundToTen(Math.max(floor, rawCalories));

  // Protein defaults by goal (single source of truth in PROTEIN_PER_KG).
  // The diet-specific plan note carries the vegetarian, vegan and Jain
  // protein guidance.
  const proteinPerKg = PROTEIN_PER_KG[input.goal];

  // Keep protein under 40% of calories so carbs never go negative.
  const proteinCap = (dailyCalories * 0.4) / 4;
  const protein_g = Math.max(
    0,
    Math.round(Math.min(proteinPerKg * input.weightKg, proteinCap)),
  );
  const fat_g = Math.max(0, Math.round((dailyCalories * 0.25) / 9));
  const carbs_g = Math.max(
    0,
    Math.round((dailyCalories - protein_g * 4 - fat_g * 9) / 4),
  );
  const fiber_g = Math.round((14 * dailyCalories) / 1000);

  return {
    ok: true,
    plan: {
      dailyCalories,
      protein_g,
      carbs_g,
      fat_g,
      fiber_g,
      bmr: Math.round(bmr),
      tdee: Math.round(tdee),
      maintenanceCalories: Math.round(tdee),
      adjustment,
      paceKgPerWeek,
      proteinPerKg,
      targetWeightKg: input.targetWeightKg,
      clampedToFloor,
      floor,
      proteinNote: proteinNoteFor(input.dietType),
    },
  };
}

/** Small helper for forms that need a reason message. */
export function planBlockMessage(outcome: PlanOutcome): string | null {
  return outcome.ok ? null : outcome.message;
}
