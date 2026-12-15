import { BrandMark } from "@/components/brand-mark";
import { ChoiceCard } from "@/components/onboarding/choice-card";
import { PlanReveal } from "@/components/onboarding/plan-reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import {
  ACTIVITY_OPTIONS,
  DIET_FILTER_NOTE,
  DIET_OPTIONS,
  GOAL_OPTIONS,
  SEX_OPTIONS,
  cmToFeetInches,
  feetInchesToCm,
  formatNumber,
  kgToLb,
  lbToKg,
  paceOptionsFor,
  resumeStepIndex,
  stepsForGoal,
  type OnboardingStepId,
  type SelectableActivity,
} from "@/lib/onboarding";
import {
  DEFAULT_PACE_BY_GOAL,
  MIN_TARGET_BMI,
  bmi,
  calculatePlan,
  checkBody,
  dailyAdjustmentFor,
  type DietType,
  type Goal,
  type Pace,
} from "@/lib/nutrition";
import { formatWeight } from "@/lib/units";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

type StepPatch = {
  goal?: Goal;
  sex?: "female" | "male";
  age?: number;
  height_cm?: number;
  weight_kg?: number;
  target_weight_kg?: number;
  activity_level?: SelectableActivity;
  diet_type?: DietType;
  pace?: Pace;
  unit_system?: "metric" | "imperial";
};

const STEP_COPY: Record<
  OnboardingStepId,
  { eyebrow: string; title: string; description: string }
> = {
  goal: {
    eyebrow: "Let’s begin",
    title: "What would you like to change?",
    description: "Pick the goal that feels right today. You can change it any time.",
  },
  "sex-age": {
    eyebrow: "About you",
    title: "A little about you",
    description: "We use this to estimate your resting energy needs.",
  },
  body: {
    eyebrow: "Your body",
    title: "Your height and weight",
    description: "No judgement here — just the numbers we need for your plan.",
  },
  target: {
    eyebrow: "Your target",
    title: "Where would you like to land?",
    description: "A target you can keep beats a fast one.",
  },
  activity: {
    eyebrow: "Your week",
    title: "How active are you?",
    description: "Choose the closest match. We’ll estimate what you burn.",
  },
  diet: {
    eyebrow: "Your kitchen",
    title: "How do you eat?",
    description: "We use this to check every scan and flag anything that looks off for your diet.",
  },
  pace: {
    eyebrow: "Your pace",
    title: "Choose your pace",
    description: "Slower changes are easier to keep. Your plan is capped at a safe pace.",
  },
  plan: {
    eyebrow: "Your plan",
    title: "Here’s your daily plan",
    description: "Built from your answers, with a safe calorie floor.",
  },
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function friendlyError(error: unknown): string {
  const data = (error as { data?: { message?: unknown } } | null)?.data;
  if (data && typeof data.message === "string") return data.message;
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-muted-foreground">{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {hint ? (
        <span className="mt-1.5 block text-[11px] leading-5 text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export default function Onboarding() {
  const profile = useQuery(api.profiles.mine);
  const ensureProfile = useMutation(api.profiles.ensure);
  const saveStep = useMutation(api.profiles.saveOnboardingStep);
  const savePlan = useMutation(api.goals.save);
  const navigate = useNavigate();
  const hydrated = useRef(false);

  const [goal, setGoal] = useState<Goal | null>(null);
  const [sex, setSex] = useState<"female" | "male" | null>(null);
  const [age, setAge] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [targetKg, setTargetKg] = useState("");
  const [activity, setActivity] = useState<SelectableActivity | null>(null);
  const [diet, setDiet] = useState<DietType | null>(null);
  const [pace, setPace] = useState<Pace | null>(null);
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");
  const [feet, setFeet] = useState("");
  const [inches, setInches] = useState("");
  const [weightLb, setWeightLb] = useState("");
  const [targetLb, setTargetLb] = useState("");

  const [stepId, setStepId] = useState<OnboardingStepId>("goal");
  const [busy, setBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  /** Set once the user confirms an unusual-but-correct BMI (soft warning). */
  const [bodyConfirmed, setBodyConfirmed] = useState(false);

  // Create the profile row if this account has never opened the app.
  useEffect(() => {
    if (profile === null) void ensureProfile();
  }, [profile, ensureProfile]);

  // Completed users skip the wizard.
  useEffect(() => {
    if (profile?.onboarded_at) navigate("/today", { replace: true });
  }, [profile?.onboarded_at, navigate]);

  // Hydrate once from saved answers so the wizard resumes where it left off.
  useEffect(() => {
    if (!profile || hydrated.current) return;
    hydrated.current = true;

    if (profile.goal) setGoal(profile.goal);
    if (profile.sex === "female" || profile.sex === "male") setSex(profile.sex);
    if (profile.age !== undefined) setAge(String(profile.age));
    if (profile.height_cm !== undefined) {
      setHeightCm(String(round1(profile.height_cm)));
      const imperialHeight = cmToFeetInches(profile.height_cm);
      setFeet(String(imperialHeight.feet));
      setInches(String(imperialHeight.inches));
    }
    if (profile.weight_kg !== undefined) {
      setWeightKg(String(round1(profile.weight_kg)));
      setWeightLb(String(round1(kgToLb(profile.weight_kg))));
    }
    if (profile.target_weight_kg !== undefined) {
      setTargetKg(String(round1(profile.target_weight_kg)));
      setTargetLb(String(round1(kgToLb(profile.target_weight_kg))));
    }
    if (profile.activity_level) {
      setActivity(
        profile.activity_level === "active"
          ? "very_active"
          : profile.activity_level,
      );
    }
    if (profile.diet_type) setDiet(profile.diet_type);
    if (profile.pace) setPace(profile.pace);
    if (profile.unit_system) setUnitSystem(profile.unit_system);

    const resumeSteps = stepsForGoal(profile.goal ?? null);
    const index = resumeStepIndex(profile);
    setStepId(resumeSteps[Math.min(index, resumeSteps.length - 1)]);
  }, [profile]);

  const steps = useMemo(() => stepsForGoal(goal), [goal]);
  const stepIndex = Math.max(0, steps.indexOf(stepId));

  useEffect(() => {
    if (!steps.includes(stepId)) {
      setStepId(steps[Math.min(Math.max(stepIndex - 1, 0), steps.length - 1)]);
    }
  }, [steps, stepId, stepIndex]);

  const ageNumber = Number(age);
  const heightNumber = Number(heightCm);
  const weightNumber = Number(weightKg);
  const targetNumber = targetKg === "" ? Number.NaN : Number(targetKg);

  const ageValid =
    Number.isInteger(ageNumber) && ageNumber >= 18 && ageNumber <= 100;
  const ageUnder18 =
    age !== "" && Number.isFinite(ageNumber) && ageNumber < 18;

  // Height and weight sanity: hard stop outside the plausible band (almost
  // always a unit mistake), soft confirm for BMI 15–17 or 45–60.
  const bodySanity =
    Number.isFinite(heightNumber) && Number.isFinite(weightNumber)
      ? checkBody({ heightCm: heightNumber, weightKg: weightNumber })
      : null;
  const bodyBlocked = bodySanity?.level === "block";
  const bodyNeedsConfirm = bodySanity?.level === "soft" && !bodyConfirmed;
  const bodyValid = bodySanity?.level === "ok" ||
    (bodySanity?.level === "soft" && bodyConfirmed);

  // A changed number invalidates an earlier "yes, that's right".
  useEffect(() => {
    setBodyConfirmed(false);
  }, [heightNumber, weightNumber]);

  const targetError = useMemo(() => {
    if (goal !== "lose") return null;
    if (!Number.isFinite(targetNumber) || targetNumber <= 0) {
      return "Enter the weight you’d like to reach.";
    }
    if (heightNumber && weightNumber) {
      if (bmi(targetNumber, heightNumber) < MIN_TARGET_BMI) {
        return "That goal would sit below a healthy body mass index. Let’s aim a little higher.";
      }
      if (targetNumber >= weightNumber) {
        return "For weight loss, choose a target below your current weight.";
      }
    }
    return null;
  }, [goal, targetNumber, heightNumber, weightNumber]);

  const targetValid =
    goal !== "lose" ||
    (Number.isFinite(targetNumber) && targetNumber > 0 && !targetError);

  const planOutcome = useMemo(() => {
    if (!goal || !sex || !activity || !diet || !ageValid || !bodyValid) {
      return null;
    }
    return calculatePlan({
      sex,
      age: ageNumber,
      heightCm: heightNumber,
      weightKg: weightNumber,
      goal,
      activityLevel: activity,
      dietType: diet,
      pace: pace ?? DEFAULT_PACE_BY_GOAL[goal],
      targetWeightKg: goal === "lose" ? targetNumber : undefined,
    });
  }, [
    goal,
    sex,
    activity,
    diet,
    ageValid,
    bodyValid,
    ageNumber,
    heightNumber,
    weightNumber,
    pace,
    targetNumber,
  ]);

  const canContinue = (() => {
    switch (stepId) {
      case "goal":
        return goal !== null;
      case "sex-age":
        return sex !== null && ageValid;
      case "body":
        return bodyValid;
      case "target":
        return targetValid;
      case "activity":
        return activity !== null;
      case "diet":
        return diet !== null;
      case "pace":
        return pace !== null;
      case "plan":
        return Boolean(planOutcome?.ok);
    }
  })();

  function switchUnits(next: "metric" | "imperial") {
    if (next === unitSystem) return;
    // The metric fields stay canonical; imperial fields are derived from them.
    // Switching back therefore returns exactly the values already entered.
    if (next === "imperial") {
      if (Number.isFinite(heightNumber)) {
        const converted = cmToFeetInches(heightNumber);
        setFeet(String(converted.feet));
        setInches(String(converted.inches));
      }
      if (Number.isFinite(weightNumber)) {
        setWeightLb(String(round1(kgToLb(weightNumber))));
      }
      if (Number.isFinite(targetNumber)) {
        setTargetLb(String(round1(kgToLb(targetNumber))));
      }
    }
    setUnitSystem(next);
  }

  function chooseGoal(next: Goal) {
    setGoal(next);
    // Lean gain is the default for muscle building; steady for weight loss.
    setPace(DEFAULT_PACE_BY_GOAL[next]);
  }

  function toggleUnits() {
    switchUnits(unitSystem === "metric" ? "imperial" : "metric");
  }

  function updateFeet(value: string) {
    setFeet(value);
    const cm =
      value === "" && inches === ""
        ? Number.NaN
        : feetInchesToCm(Number(value || 0), Number(inches || 0));
    setHeightCm(Number.isFinite(cm) && cm > 0 ? String(round1(cm)) : "");
  }

  function updateInches(value: string) {
    setInches(value);
    const cm =
      value === "" && feet === ""
        ? Number.NaN
        : feetInchesToCm(Number(feet || 0), Number(value || 0));
    setHeightCm(Number.isFinite(cm) && cm > 0 ? String(round1(cm)) : "");
  }

  function updateWeightLb(value: string) {
    setWeightLb(value);
    const kg = lbToKg(Number(value || 0));
    setWeightKg(Number.isFinite(kg) && kg > 0 ? String(round1(kg)) : "");
  }

  function updateTargetLb(value: string) {
    setTargetLb(value);
    const kg = lbToKg(Number(value || 0));
    setTargetKg(Number.isFinite(kg) && kg > 0 ? String(round1(kg)) : "");
  }

  function buildPatch(step: OnboardingStepId): StepPatch | null {
    switch (step) {
      case "goal":
        return goal ? { goal } : null;
      case "sex-age":
        return sex && ageValid ? { sex, age: Math.round(ageNumber) } : null;
      case "body":
        return bodyValid
          ? {
              height_cm: round1(heightNumber),
              weight_kg: round1(weightNumber),
              unit_system: unitSystem,
            }
          : null;
      case "target":
        return goal === "lose"
          ? targetValid
            ? { target_weight_kg: round1(targetNumber) }
            : null
          : {};
      case "activity":
        return activity ? { activity_level: activity } : null;
      case "diet":
        return diet ? { diet_type: diet } : null;
      case "pace":
        return pace ? { pace } : null;
      default:
        return null;
    }
  }

  async function persistStep(step: OnboardingStepId, nextIndex: number) {
    const patch = buildPatch(step);
    if (!patch) return;
    await saveStep({ ...patch, onboarding_step: nextIndex });
  }

  async function goNext() {
    if (!canContinue || busy) return;
    const nextStep = steps[stepIndex + 1];
    if (!nextStep) return;

    setBusy(true);
    try {
      await persistStep(stepId, stepIndex + 1);
      setStepId(nextStep);
      setPlanError(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  async function goBack() {
    if (stepIndex === 0 || busy) return;
    const previousStep = steps[stepIndex - 1];
    if (!previousStep) return;

    setBusy(true);
    try {
      // Keep partial answers even if the current step isn’t valid yet.
      await persistStep(stepId, stepIndex - 1);
    } catch {
      // Never block going back on a save error.
    } finally {
      setStepId(previousStep);
      setBusy(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function finish() {
    if (
      busy ||
      !goal ||
      !sex ||
      !activity ||
      !diet ||
      !planOutcome?.ok
    ) {
      return;
    }

    setBusy(true);
    setPlanError(null);
    try {
      await savePlan({
        goal,
        sex,
        age: Math.round(ageNumber),
        height_cm: round1(heightNumber),
        weight_kg: round1(weightNumber),
        target_weight_kg: goal === "lose" ? round1(targetNumber) : undefined,
        activity_level: activity,
        diet_type: diet,
        pace: pace ?? DEFAULT_PACE_BY_GOAL[goal],
        unit_system: unitSystem,
      });
      toast.success("Your plan is ready. Let’s start with your next meal.");
      navigate("/today", { replace: true });
    } catch (error) {
      setPlanError(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  const copy = STEP_COPY[stepId];
  // The total is fixed once the goal is known (maintenance skips two steps).
  // Before that we show only the bar, because the flow length is undecided.
  const totalSteps = goal ? steps.length : null;
  const progress = ((stepIndex + 1) / steps.length) * 100;

  if (!profile) {
    return (
      <main className="grid min-h-screen place-items-center px-6">
        <div className="clay flex items-center gap-3 px-6 py-5">
          <Loader2 className="size-5 animate-spin text-primary" />
          <p className="text-sm font-semibold text-muted-foreground">
            Opening your kitchen…
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-2xl">
        <header>
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-2.5">
              <BrandMark className="size-10" />
              <span className="font-display text-lg font-extrabold">Thali AI</span>
            </Link>
            {totalSteps ? (
              <span className="clay-pill bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground shadow-[var(--clay-shadow-sm)]">
                Step {stepIndex + 1} of {totalSteps}
              </span>
            ) : null}
          </div>

          <div
            className="mt-5 h-3 overflow-hidden rounded-full bg-[var(--clay-inset-bg)] shadow-[var(--clay-shadow-inset)]"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={totalSteps ?? steps.length}
            aria-valuenow={stepIndex + 1}
            aria-valuetext={
              totalSteps
                ? `Step ${stepIndex + 1} of ${totalSteps}`
                : `Step ${stepIndex + 1}`
            }
            aria-label="Onboarding progress"
          >
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </header>

        <div className="clay-lg mt-5 p-5 sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary-ink">
            {copy.eyebrow}
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-balance sm:text-3xl">
            {copy.title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {copy.description}
          </p>

          <div className="mt-6">
            {stepId === "goal" ? (
              <div className="grid gap-3" role="radiogroup" aria-label="Goal">
                {GOAL_OPTIONS.map((option) => (
                  <ChoiceCard
                    key={option.value}
                    selected={goal === option.value}
                    onSelect={() => chooseGoal(option.value)}
                    title={option.label}
                    description={option.description}
                    emoji={option.emoji}
                  />
                ))}
              </div>
            ) : null}

            {stepId === "sex-age" ? (
              <div className="space-y-5">
                <div
                  className="grid gap-3 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Sex"
                >
                  {SEX_OPTIONS.map((option) => (
                    <ChoiceCard
                      key={option.value}
                      selected={sex === option.value}
                      onSelect={() => setSex(option.value)}
                      title={option.label}
                      description={option.description}
                    />
                  ))}
                </div>

                <Field
                  label="Age"
                  hint="Thali AI builds calorie plans for adults aged 18 to 100."
                >
                  <Input
                    inputMode="numeric"
                    value={age}
                    onChange={(event) => setAge(event.target.value)}
                    placeholder="e.g. 29"
                    aria-invalid={ageUnder18}
                  />
                </Field>

                {ageUnder18 ? (
                  <p className="rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
                    Thali AI is built for adults 18 and over, so we can’t create
                    a calorie plan for you just yet. Please come back when you’re
                    18 — we’ll be here.
                  </p>
                ) : null}
                {age !== "" && !ageUnder18 && !ageValid ? (
                  <p className="rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
                    Please enter an age between 18 and 100 so we can build a safe
                    plan.
                  </p>
                ) : null}
              </div>
            ) : null}

            {stepId === "body" ? (
              <div className="space-y-5">
                <div
                  className="inline-flex rounded-full bg-[var(--clay-inset-bg)] p-1 shadow-[var(--clay-shadow-inset)]"
                  role="group"
                  aria-label="Units"
                >
                  {(["metric", "imperial"] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => switchUnits(unit)}
                      aria-pressed={unitSystem === unit}
                      className={
                        unitSystem === unit
                          ? "rounded-full bg-primary px-3.5 py-1.5 text-[11px] font-bold text-primary-foreground"
                          : "rounded-full px-3.5 py-1.5 text-[11px] font-bold text-muted-foreground"
                      }
                    >
                      {unit === "metric" ? "Metric (kg, cm)" : "Imperial (lb, ft)"}
                    </button>
                  ))}
                </div>

                {unitSystem === "metric" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Height (cm)">
                      <Input
                        inputMode="decimal"
                        value={heightCm}
                        onChange={(event) => setHeightCm(event.target.value)}
                        placeholder="e.g. 165"
                      />
                    </Field>
                    <Field label="Weight (kg)">
                      <Input
                        inputMode="decimal"
                        value={weightKg}
                        onChange={(event) => setWeightKg(event.target.value)}
                        placeholder="e.g. 68"
                      />
                    </Field>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <Field label="Height (feet)">
                        <Input
                          inputMode="numeric"
                          value={feet}
                          onChange={(event) => updateFeet(event.target.value)}
                          placeholder="5"
                        />
                      </Field>
                      <Field label="Height (inches)">
                        <Input
                          inputMode="decimal"
                          value={inches}
                          onChange={(event) => updateInches(event.target.value)}
                          placeholder="6"
                        />
                      </Field>
                    </div>
                    <Field label="Weight (lb)">
                      <Input
                        inputMode="decimal"
                        value={weightLb}
                        onChange={(event) => updateWeightLb(event.target.value)}
                        placeholder="e.g. 150"
                      />
                    </Field>
                  </div>
                )}

                <p className="text-[11px] leading-5 text-muted-foreground">
                  We store your measurements in metric (kg, cm) and convert them
                  for display. Switching units never changes the numbers you
                  already entered.
                </p>

                {bodySanity?.level === "ok" ? (
                  <p className="clay-pill inline-flex bg-muted px-3 py-1.5 text-[11px] font-bold text-muted-foreground">
                    BMI {bodySanity.bmi} · {formatWeight(weightNumber, unitSystem)}
                  </p>
                ) : null}

                {bodyBlocked ? (
                  <div className="rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
                    <p className="font-bold">{bodySanity?.message}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="secondary" onClick={toggleUnits}>
                        Switch to {unitSystem === "metric" ? "pounds and feet" : "kilograms and centimetres"}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {bodyNeedsConfirm ? (
                  <div className="rounded-2xl bg-clay-butter/70 p-3 text-xs leading-5 text-clay-cocoa dark:text-foreground">
                    <p className="font-bold">{bodySanity?.message}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setBodyConfirmed(true)}
                      >
                        Yes, that’s right
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={toggleUnits}>
                        Switch units
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {stepId === "target" ? (
              <div className="space-y-4">
                <div
                  className="inline-flex rounded-full bg-[var(--clay-inset-bg)] p-1 shadow-[var(--clay-shadow-inset)]"
                  role="group"
                  aria-label="Units"
                >
                  {(["metric", "imperial"] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => switchUnits(unit)}
                      aria-pressed={unitSystem === unit}
                      className={
                        unitSystem === unit
                          ? "rounded-full bg-primary px-3.5 py-1.5 text-[11px] font-bold text-primary-foreground"
                          : "rounded-full px-3.5 py-1.5 text-[11px] font-bold text-muted-foreground"
                      }
                    >
                      {unit === "metric" ? "Metric (kg, cm)" : "Imperial (lb, ft)"}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="clay-pill bg-muted px-3 py-1.5 text-[11px] font-bold text-muted-foreground">
                    Today: {formatWeight(weightNumber || 0, unitSystem)}
                  </span>
                  <span className="clay-pill bg-muted px-3 py-1.5 text-[11px] font-bold text-muted-foreground">
                    Target BMI must be 18.5 or above
                  </span>
                </div>

                <Field
                  label={`Target weight (${unitSystem === "metric" ? "kg" : "lb"})`}
                  hint="You can adjust this later in settings."
                >
                  {unitSystem === "metric" ? (
                    <Input
                      inputMode="decimal"
                      value={targetKg}
                      onChange={(event) => setTargetKg(event.target.value)}
                      placeholder="e.g. 62"
                    />
                  ) : (
                    <Input
                      inputMode="decimal"
                      value={targetLb}
                      onChange={(event) => updateTargetLb(event.target.value)}
                      placeholder="e.g. 136"
                    />
                  )}
                </Field>

                {targetError ? (
                  <p className="rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
                    {targetError}
                  </p>
                ) : (
                  <p className="rounded-2xl bg-clay-mint/50 p-3 text-xs leading-5 text-clay-cocoa">
                    A target you can keep beats a fast one. We’ll build a pace
                    around it.
                  </p>
                )}
              </div>
            ) : null}

            {stepId === "activity" ? (
              <div className="grid gap-3" role="radiogroup" aria-label="Activity">
                {ACTIVITY_OPTIONS.map((option) => (
                  <ChoiceCard
                    key={option.value}
                    selected={activity === option.value}
                    onSelect={() => setActivity(option.value)}
                    title={option.label}
                    description={option.description}
                  />
                ))}
              </div>
            ) : null}

            {stepId === "diet" ? (
              <div className="space-y-4">
                <div
                  className="grid gap-3 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Diet"
                >
                  {DIET_OPTIONS.map((option) => (
                    <ChoiceCard
                      key={option.value}
                      selected={diet === option.value}
                      onSelect={() => setDiet(option.value)}
                      title={option.label}
                      description={option.description}
                      emoji={option.emoji}
                    />
                  ))}
                </div>
                <p className="flex items-start gap-2 rounded-2xl bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                  {DIET_FILTER_NOTE}
                </p>
              </div>
            ) : null}

            {stepId === "pace" ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Pace">
                  {paceOptionsFor(goal).map((option) => {
                    const adjustment = Math.abs(
                      dailyAdjustmentFor(goal ?? "lose", option.kgPerWeek),
                    );
                    return (
                      <ChoiceCard
                        key={option.value}
                        selected={pace === option.value}
                        onSelect={() => setPace(option.value)}
                        title={option.label}
                        description={`${option.description} About ${formatNumber(
                          adjustment,
                        )} kcal a day ${goal === "gain" ? "surplus" : "deficit"}.`}
                        trailing={
                          <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                            {option.kgPerWeek} kg/wk
                          </span>
                        }
                        badge={option.badge}
                      />
                    );
                  })}
                </div>
                {goal === "gain" ? (
                  <p className="rounded-2xl bg-clay-mint/50 p-3 text-xs leading-5 text-clay-cocoa">
                    A small surplus with high protein builds muscle with less
                    fat. Gain is capped at 0.4 kg a week, and we never plan below
                    1,200 kcal for women or 1,500 kcal for men.
                  </p>
                ) : (
                  <p className="rounded-2xl bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
                    We cap weight loss at 0.75 kg a week, and we never plan below
                    1,200 kcal for women or 1,500 kcal for men. If your plan hits
                    that floor, we’ll say so.
                  </p>
                )}
              </div>
            ) : null}

            {stepId === "plan" ? (
              <div>
                {planOutcome?.ok ? (
                  <PlanReveal
                    plan={planOutcome.plan}
                    goal={goal ?? "maintain"}
                    diet={diet ?? "vegetarian"}
                    unitSystem={unitSystem}
                  />
                ) : (
                  <div className="rounded-[1.5rem] bg-muted/70 p-5">
                    <p className="font-display text-lg font-extrabold">
                      Let’s adjust one answer
                    </p>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {planOutcome && !planOutcome.ok
                        ? planOutcome.message
                        : "We need a few more answers before we can build your plan."}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      className="mt-4"
                      onClick={() => {
                        const reason = planOutcome && !planOutcome.ok ? planOutcome.reason : null;
                        if (reason === "minor") setStepId("sex-age");
                        else if (
                          reason === "unrealistic_target" ||
                          reason === "target_direction" ||
                          reason === "missing_target"
                        )
                          setStepId("target");
                        else if (
                          reason === "invalid_input" ||
                          reason === "implausible_body"
                        )
                          setStepId("body");
                        else setStepId("goal");
                      }}
                    >
                      Review my answers
                    </Button>
                  </div>
                )}

                {planError ? (
                  <p className="mt-4 rounded-2xl bg-destructive/10 p-3 text-xs font-semibold leading-5 text-destructive">
                    {planError}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-7 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              data-onboarding-back
              onClick={goBack}
              disabled={stepIndex === 0 || busy}
              className={stepIndex === 0 ? "invisible" : undefined}
            >
              <ArrowLeft className="size-4" />
              Back
            </Button>

            {stepId === "plan" ? (
              <Button
                type="button"
                onClick={finish}
                disabled={busy || !planOutcome?.ok}
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving your plan
                  </>
                ) : (
                  <>
                    Save my plan
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={goNext}
                disabled={!canContinue || busy}
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        <p className="mt-5 text-center text-[11px] leading-5 text-muted-foreground">
          Estimates only, not medical advice. Talk to a doctor if you have a
          medical condition or are pregnant.
        </p>
      </div>
    </main>
  );
}
