import { Info, Sparkles } from "lucide-react";

import { dietLabel, formatNumber, goalLabel, kgToLb } from "@/lib/onboarding";
import type { DietType, Goal, NutritionPlan } from "@/lib/nutrition";

const MACROS = [
  { key: "protein_g", label: "Protein", color: "var(--chart-2)" },
  { key: "carbs_g", label: "Carbs", color: "var(--chart-4)" },
  { key: "fat_g", label: "Fat", color: "var(--chart-3)" },
] as const;

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span>{label}</span>
      <span className="font-semibold text-foreground">{value}</span>
    </div>
  );
}

export function PlanReveal({
  plan,
  goal,
  diet,
  unitSystem,
}: {
  plan: NutritionPlan;
  goal: Goal;
  diet: DietType;
  unitSystem: "metric" | "imperial";
}) {
  const targetLabel =
    plan.targetWeightKg !== undefined
      ? `${formatNumber(
          unitSystem === "imperial"
            ? kgToLb(plan.targetWeightKg)
            : plan.targetWeightKg,
        )} ${unitSystem === "imperial" ? "lb" : "kg"}`
      : null;

  const adjustmentLabel =
    plan.adjustment === 0
      ? "No deficit or surplus"
      : `${formatNumber(Math.abs(plan.adjustment))} kcal daily ${
          plan.adjustment < 0 ? "deficit" : "surplus"
        }`;

  return (
    <div>
      <div className="clay-inset rounded-[1.5rem] px-5 py-6 text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          Your daily target
        </p>
        <p className="mt-1 font-display text-5xl font-extrabold leading-none sm:text-6xl">
          {formatNumber(plan.dailyCalories)}
        </p>
        <p className="mt-1 text-xs font-bold text-muted-foreground">kcal per day</p>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <span className="clay-pill bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-foreground">
            {goalLabel(goal)}
          </span>
          <span className="clay-pill bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-foreground">
            {dietLabel(diet)}
          </span>
          {targetLabel ? (
            <span className="clay-pill bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-foreground">
              Goal {targetLabel}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        {MACROS.map((macro) => (
          <div
            key={macro.key}
            className="rounded-2xl bg-card p-3 text-center shadow-[var(--clay-shadow-sm)]"
          >
            <span
              className="mx-auto block h-1.5 w-8 rounded-full"
              style={{ background: macro.color }}
              aria-hidden
            />
            <p className="mt-2 font-display text-xl font-extrabold leading-none">
              {plan[macro.key]}
              <span className="ml-0.5 text-[10px] font-bold text-muted-foreground">g</span>
            </p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {macro.label}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-3 rounded-2xl bg-muted/60 p-3 text-center text-[11px] font-semibold leading-5 text-muted-foreground">
        {adjustmentLabel}
        {plan.paceKgPerWeek > 0
          ? ` · about ${plan.paceKgPerWeek} kg a week`
          : ""}
        {targetLabel ? ` · target ${targetLabel}` : ""}
      </p>

      {plan.clampedToFloor ? (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
          <Info className="mt-0.5 size-4 shrink-0" />
          We’ve kept your plan at the{" "}
          {formatNumber(plan.floor)} kcal safety floor rather than going lower.
          A slower pace is safer and easier to keep.
        </p>
      ) : null}

      <details className="clay-inset mt-4 rounded-2xl p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold">
          How we calculated this
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Details
          </span>
        </summary>
        <div className="mt-3 space-y-1.5 text-xs leading-5 text-muted-foreground">
          <DetailRow
            label="Resting energy (Mifflin–St Jeor)"
            value={`${formatNumber(plan.bmr)} kcal`}
          />
          <DetailRow
            label="With your activity level"
            value={`${formatNumber(plan.maintenanceCalories)} kcal`}
          />
          <DetailRow
            label={
              plan.adjustment < 0
                ? "Daily deficit"
                : plan.adjustment > 0
                  ? "Daily surplus"
                  : "Daily adjustment"
            }
            value={
              plan.adjustment === 0
                ? "None"
                : `${formatNumber(Math.abs(plan.adjustment))} kcal`
            }
          />
          <DetailRow
            label="Protein"
            value={`${plan.proteinPerKg} g per kg of body weight`}
          />
          <DetailRow label="Fibre" value={`${plan.fiber_g} g`} />
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
          We start with the Mifflin–St Jeor equation, multiply by an activity
          factor, then adjust for your goal. Your macro split keeps protein high
          and fat at about a quarter of your calories.
        </p>
      </details>

      <p className="mt-4 flex items-start gap-2 rounded-2xl bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
        {plan.proteinNote}
      </p>

      <p className="mt-4 text-center text-[11px] leading-5 text-muted-foreground">
        Estimates only, not medical advice. Talk to a doctor if you have a
        medical condition or are pregnant.
      </p>
    </div>
  );
}
