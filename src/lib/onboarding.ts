import type { ActivityLevel, DietType, Goal, Pace } from "./nutrition";

export type SelectableActivity = Exclude<ActivityLevel, "active">;

export type OnboardingStepId =
  | "goal"
  | "sex-age"
  | "body"
  | "target"
  | "activity"
  | "diet"
  | "pace"
  | "plan";

export const GOAL_OPTIONS: {
  value: Goal;
  label: string;
  description: string;
  emoji: string;
}[] = [
  {
    value: "lose",
    label: "Lose weight",
    description: "A steady calorie deficit with protein kept high.",
    emoji: "⚖️",
  },
  {
    value: "maintain",
    label: "Maintain",
    description: "Keep your weight steady and build better habits.",
    emoji: "🌿",
  },
  {
    value: "gain",
    label: "Build muscle",
    description: "A small surplus to support training and recovery.",
    emoji: "🏋️",
  },
];

export const SEX_OPTIONS: {
  value: "female" | "male";
  label: string;
  description: string;
}[] = [
  { value: "female", label: "Female", description: "Calorie floor: 1,200 kcal" },
  { value: "male", label: "Male", description: "Calorie floor: 1,500 kcal" },
];

export const ACTIVITY_OPTIONS: {
  value: SelectableActivity;
  label: string;
  description: string;
}[] = [
  {
    value: "sedentary",
    label: "Mostly sitting",
    description: "Desk job, little walking, under 30 minutes of movement a day.",
  },
  {
    value: "light",
    label: "Lightly active",
    description: "Some walking most days, or 1–2 workouts a week.",
  },
  {
    value: "moderate",
    label: "Moderately active",
    description: "3–4 workouts a week, or a job that keeps you on your feet.",
  },
  {
    value: "very_active",
    label: "Very active",
    description: "5+ workouts a week, sport, or physical work all day.",
  },
];

export const DIET_OPTIONS: {
  value: DietType;
  label: string;
  description: string;
  emoji: string;
}[] = [
  {
    value: "vegetarian",
    label: "Vegetarian",
    description: "Dairy is fine, no eggs, meat or fish.",
    emoji: "🥬",
  },
  {
    value: "non_vegetarian",
    label: "Non-vegetarian",
    description: "Everything, including eggs, meat and fish.",
    emoji: "🍗",
  },
  {
    value: "eggetarian",
    label: "Eggetarian",
    description: "Vegetarian plus eggs, no meat or fish.",
    emoji: "🥚",
  },
  {
    value: "vegan",
    label: "Vegan",
    description: "No dairy, eggs, meat or fish.",
    emoji: "🌱",
  },
  {
    value: "jain",
    label: "Jain",
    description: "Vegetarian, and no onion, garlic or root vegetables.",
    emoji: "🪔",
  },
];

export const PACE_OPTIONS: {
  value: Pace;
  label: string;
  description: string;
  kgPerWeek: number;
}[] = [
  {
    value: "gentle",
    label: "Gentle",
    description: "0.25 kg a week — slower, easier to hold on to.",
    kgPerWeek: 0.25,
  },
  {
    value: "steady",
    label: "Steady",
    description: "0.5 kg a week — a brisker pace with more structure.",
    kgPerWeek: 0.5,
  },
];

/**
 * Pace choices differ by goal. Losing weight offers gentle/steady; building
 * muscle offers a lean gain (the default) and a faster cap of 0.4 kg a week,
 * because a bigger surplus mostly adds fat.
 */
export const GAIN_PACE_OPTIONS: {
  value: Pace;
  label: string;
  description: string;
  kgPerWeek: number;
  badge: string;
}[] = [
  {
    value: "gentle",
    label: "Lean gain",
    description:
      "A small surplus with high protein builds muscle with less fat.",
    kgPerWeek: 0.25,
    badge: "Recommended",
  },
  {
    value: "steady",
    label: "Faster",
    description: "A slightly bigger surplus for faster scale progress.",
    kgPerWeek: 0.4,
    badge: "Maximum",
  },
];

export function paceOptionsFor(goal: Goal | null | undefined): {
  value: Pace;
  label: string;
  description: string;
  kgPerWeek: number;
  badge?: string;
}[] {
  return goal === "gain" ? GAIN_PACE_OPTIONS : PACE_OPTIONS;
}

export function goalLabel(goal: Goal): string {
  return GOAL_OPTIONS.find((option) => option.value === goal)?.label ?? "Maintain";
}

/** How the diet step explains filtering — a flag, never a guarantee. */
export const DIET_FILTER_NOTE =
  "We check every scan against your diet and flag anything that looks off — eggs in a veg thali, onion in Jain, dairy in vegan. You keep or remove each flagged item yourself. AI estimates can still be wrong, so give the plate a quick look.";

export function dietLabel(diet: DietType): string {
  return DIET_OPTIONS.find((option) => option.value === diet)?.label ?? "Vegetarian";
}

export function activityLabel(activity: ActivityLevel): string {
  return (
    ACTIVITY_OPTIONS.find((option) => option.value === activity)?.label ??
    "Moderately active"
  );
}

export function stepsForGoal(goal: Goal | null | undefined): OnboardingStepId[] {
  const steps: OnboardingStepId[] = [
    "goal",
    "sex-age",
    "body",
    "target",
    "activity",
    "diet",
    "pace",
    "plan",
  ];
  if (goal === "maintain") {
    return steps.filter((step) => step !== "target" && step !== "pace");
  }
  // Building muscle is paced by the surplus, not a target weight: the app
  // still accepts an optional target in Settings, but never asks for one here.
  if (goal === "gain") {
    return steps.filter((step) => step !== "target");
  }
  return steps;
}

interface ResumeProfile {
  goal?: Goal | null;
  sex?: "female" | "male" | "other" | null;
  age?: number;
  height_cm?: number;
  weight_kg?: number;
  target_weight_kg?: number;
  activity_level?: ActivityLevel;
  diet_type?: DietType;
  pace?: Pace;
  onboarding_step?: number;
}

/** Finds where a returning user left off, backed by the data they already saved. */
export function resumeStepIndex(profile: ResumeProfile | null | undefined): number {
  if (!profile) return 0;
  const goal = profile.goal ?? null;
  const steps = stepsForGoal(goal);
  const savedIndex = Math.min(
    Math.max(profile.onboarding_step ?? 0, 0),
    steps.length - 1,
  );

  let firstIncomplete = steps.length - 1;
  if (!profile.goal) firstIncomplete = 0;
  else if (!profile.sex || profile.age === undefined) firstIncomplete = 1;
  else if (profile.height_cm === undefined || profile.weight_kg === undefined)
    firstIncomplete = 2;
  else if (goal === "lose" && profile.target_weight_kg === undefined)
    firstIncomplete = steps.indexOf("target");
  else if (!profile.activity_level) firstIncomplete = steps.indexOf("activity");
  else if (!profile.diet_type) firstIncomplete = steps.indexOf("diet");
  else if (goal !== "maintain" && !profile.pace) firstIncomplete = steps.indexOf("pace");

  return Math.min(savedIndex, Math.max(firstIncomplete, 0));
}

export const LB_PER_KG = 2.2046226218;

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG;
}

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG;
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = cm / 2.54;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round((totalInches - feet * 12) * 2) / 2;
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * 2.54;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN").format(Math.round(value));
}
