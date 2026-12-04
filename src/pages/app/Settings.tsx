import { AppShell } from "@/components/app/app-shell";
import { PageHeader, PhaseChip } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import {
  ACTIVITY_OPTIONS,
  DIET_OPTIONS,
  GOAL_OPTIONS,
  SEX_OPTIONS,
  cmToFeetInches,
  feetInchesToCm,
  formatNumber,
  kgToLb,
  lbToKg,
  paceOptionsFor,
  type SelectableActivity,
} from "@/lib/onboarding";
import {
  DEFAULT_PACE_BY_GOAL,
  MIN_TARGET_BMI,
  PLAN_VERSION,
  PROTEIN_PER_KG,
  bmi,
  checkBody,
  type DietType,
  type Goal,
  type Pace,
} from "@/lib/nutrition";
import { formatHeight, formatWeight } from "@/lib/units";
import { CONSENT_POINTS, hasCurrentConsent } from "@/lib/consent";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { format } from "date-fns";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Check,
  CircleUser,
  CreditCard,
  Database,
  Download,
  Globe2,
  ImageOff,
  Loader2,
  LogOut,
  Mail,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Gauge,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

const ROADMAP = [
  { phase: 1, title: "Foundation", detail: "Clay theme, navigation, data model, auth" },
  { phase: 2, title: "Onboarding", detail: "Safety-guarded plan, diet filters, real dashboard targets" },
  { phase: 3, title: "AI scan", detail: "Camera, Gemini action, result + Fix-it chips" },
  { phase: 4, title: "Food database", detail: "300+ Indian dishes, Hinglish parsing, favourites" },
  { phase: 5, title: "Progress", detail: "Weight log, 7/30-day charts, streaks, reminders" },
  { phase: 6, title: "Paywall", detail: "RevenueCat, free limits, INR pricing, analytics" },
  { phase: 7, title: "Ship", detail: "Privacy tools, deletion, Capacitor Android AAB (iOS later), store listing" },
];

function ChoicePill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "clay-press rounded-full px-3 py-1.5 text-xs font-bold transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
          : "bg-muted text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Row({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
      {children ? <div className="shrink-0 self-center">{children}</div> : null}
    </div>
  );
}

export default function Settings() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const profile = useQuery(api.profiles.mine);
  const updateName = useMutation(api.profiles.updateName);
  const updatePreferences = useMutation(api.profiles.updatePreferences);
  const recordConsent = useMutation(api.profiles.recordConsent);
  const plan = useQuery(api.goals.active);
  const recalculatePlan = useMutation(api.goals.recalculate);
  const { theme, setTheme } = useTheme();

  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);

  const [goalDraft, setGoalDraft] = useState<Goal>("maintain");
  const [dietDraft, setDietDraft] = useState<DietType>("vegetarian");
  const [activityDraft, setActivityDraft] =
    useState<SelectableActivity>("moderate");
  const [paceDraft, setPaceDraft] = useState<Pace>("steady");
  const [unitDraft, setUnitDraft] = useState<"metric" | "imperial">("metric");
  const [targetDraft, setTargetDraft] = useState("");
  const [recalcBusy, setRecalcBusy] = useState(false);
  const [recalcError, setRecalcError] = useState<string | null>(null);

  // Body fields are edited here too. Metric stays canonical; imperial fields
  // are derived views of the same values.
  const [sexDraft, setSexDraft] = useState<"female" | "male">("female");
  const [ageDraft, setAgeDraft] = useState("");
  const [heightInput, setHeightInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [feetInput, setFeetInput] = useState("");
  const [inchesInput, setInchesInput] = useState("");
  const [weightLbInput, setWeightLbInput] = useState("");
  const [bodyConfirmed, setBodyConfirmed] = useState(false);

  useEffect(() => {
    if (profile?.name) setName(profile.name);
  }, [profile?.name]);

  useEffect(() => {
    if (!profile) return;
    setGoalDraft(profile.goal ?? "maintain");
    setDietDraft(profile.diet_type ?? "vegetarian");
    setActivityDraft(
      profile.activity_level === "active"
        ? "very_active"
        : (profile.activity_level ?? "moderate"),
    );
    setPaceDraft(profile.pace ?? "steady");
    setUnitDraft(profile.unit_system ?? "metric");
    setTargetDraft(
      profile.target_weight_kg !== undefined
        ? String(Math.round(profile.target_weight_kg * 10) / 10)
        : "",
    );
    if (profile.sex === "female" || profile.sex === "male") {
      setSexDraft(profile.sex);
    }
    if (profile.age !== undefined) setAgeDraft(String(profile.age));
    if (profile.height_cm !== undefined) {
      setHeightInput(String(Math.round(profile.height_cm * 10) / 10));
      const parts = cmToFeetInches(profile.height_cm);
      setFeetInput(String(parts.feet));
      setInchesInput(String(parts.inches));
    }
    if (profile.weight_kg !== undefined) {
      setWeightInput(String(Math.round(profile.weight_kg * 10) / 10));
      setWeightLbInput(String(Math.round(kgToLb(profile.weight_kg) * 10) / 10));
    }
  }, [
    profile,
    profile?.goal,
    profile?.diet_type,
    profile?.activity_level,
    profile?.pace,
    profile?.unit_system,
    profile?.target_weight_kg,
    profile?.sex,
    profile?.age,
    profile?.height_cm,
    profile?.weight_kg,
  ]);

  const targetNumber = targetDraft === "" ? Number.NaN : Number(targetDraft);
  const heightValue = heightInput === "" ? Number.NaN : Number(heightInput);
  const weightValue = weightInput === "" ? Number.NaN : Number(weightInput);
  const ageValue = ageDraft === "" ? Number.NaN : Number(ageDraft);

  const bodySanity =
    Number.isFinite(heightValue) && Number.isFinite(weightValue)
      ? checkBody({ heightCm: heightValue, weightKg: weightValue })
      : null;
  const bodyBlocked = bodySanity?.level === "block";
  const bodyNeedsConfirm = bodySanity?.level === "soft" && !bodyConfirmed;
  const ageIssue =
    ageDraft === "" || !Number.isInteger(ageValue) || ageValue < 18 || ageValue > 100
      ? "Enter an age between 18 and 100."
      : null;

  useEffect(() => {
    setBodyConfirmed(false);
  }, [heightValue, weightValue]);

  const targetIssue = (() => {
    if (goalDraft === "maintain") return null;
    if (!Number.isFinite(targetNumber) || targetNumber <= 0) {
      // A target weight is optional when building muscle.
      return goalDraft === "lose" ? "Add a target weight for this goal." : null;
    }
    if (targetNumber < 35 || targetNumber > 300) {
      return "That target weight is outside the range we can plan for.";
    }
    if (Number.isFinite(heightValue) && bmi(targetNumber, heightValue) < MIN_TARGET_BMI) {
      return "That goal would sit below a healthy body mass index. Let’s aim a little higher.";
    }
    if (Number.isFinite(weightValue)) {
      if (goalDraft === "lose" && targetNumber >= weightValue) {
        return "For weight loss, choose a target below your current weight.";
      }
      if (goalDraft === "gain" && targetNumber <= weightValue) {
        return "To build muscle, choose a target above your current weight.";
      }
    }
    return null;
  })();

  const targetInputValue =
    unitDraft === "metric"
      ? targetDraft
      : targetDraft !== "" && Number.isFinite(Number(targetDraft))
        ? String(Math.round(kgToLb(Number(targetDraft)) * 10) / 10)
        : "";

  const saveName = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingName(true);
    try {
      await updateName({ name });
      toast.success("Name updated in your clay kitchen.");
    } catch {
      toast.error("Could not save your name. Please try again.");
    } finally {
      setSavingName(false);
    }
  };

  const setImageRetention = async (next: boolean) => {
    try {
      await updatePreferences({ store_meal_images: next });
      toast.success(
        next
          ? "Meal photos will be kept in your private storage."
          : "Meal photos will be deleted right after analysis.",
      );
    } catch {
      toast.error("Could not update photo retention.");
    }
  };

  const acceptConsent = async () => {
    setConsentBusy(true);
    try {
      await recordConsent({ accepted: true });
      toast.success("Consent recorded. You can withdraw it any time.");
    } catch {
      toast.error("Could not record consent. Please try again.");
    } finally {
      setConsentBusy(false);
    }
  };

  const handleTargetChange = (value: string) => {
    if (unitDraft === "metric") {
      setTargetDraft(value);
      return;
    }
    const kg = lbToKg(Number(value || 0));
    setTargetDraft(
      Number.isFinite(kg) && kg > 0 ? String(Math.round(kg * 10) / 10) : "",
    );
  };

  /** Switching units re-renders the same metric values, it never re-reads them. */
  const switchUnitDraft = (next: "metric" | "imperial") => {
    if (next === "imperial") {
      if (Number.isFinite(heightValue)) {
        const parts = cmToFeetInches(heightValue);
        setFeetInput(String(parts.feet));
        setInchesInput(String(parts.inches));
      }
      if (Number.isFinite(weightValue)) {
        setWeightLbInput(String(Math.round(kgToLb(weightValue) * 10) / 10));
      }
    }
    setUnitDraft(next);
  };

  const updateFeetDraft = (value: string) => {
    setFeetInput(value);
    if (value === "" && inchesInput === "") return;
    const cm = feetInchesToCm(Number(value || 0), Number(inchesInput || 0));
    if (Number.isFinite(cm) && cm > 0) {
      setHeightInput(String(Math.round(cm * 10) / 10));
    }
  };

  const updateInchesDraft = (value: string) => {
    setInchesInput(value);
    if (value === "" && feetInput === "") return;
    const cm = feetInchesToCm(Number(feetInput || 0), Number(value || 0));
    if (Number.isFinite(cm) && cm > 0) {
      setHeightInput(String(Math.round(cm * 10) / 10));
    }
  };

  const updateWeightLbDraft = (value: string) => {
    setWeightLbInput(value);
    const kg = lbToKg(Number(value || 0));
    if (Number.isFinite(kg) && kg > 0) {
      setWeightInput(String(Math.round(kg * 10) / 10));
    }
  };

  const chooseGoalDraft = (next: Goal) => {
    setGoalDraft(next);
    // Muscle building defaults to a lean gain.
    setPaceDraft(DEFAULT_PACE_BY_GOAL[next]);
  };

  const savePlanChanges = async () => {
    if (targetIssue || ageIssue || bodyBlocked || bodyNeedsConfirm) return;
    setRecalcBusy(true);
    setRecalcError(null);
    try {
      await recalculatePlan({
        goal: goalDraft,
        diet_type: dietDraft,
        activity_level: activityDraft,
        unit_system: unitDraft,
        pace: paceDraft,
        sex: sexDraft,
        age: Math.round(ageValue),
        height_cm: Math.round(heightValue * 10) / 10,
        weight_kg: Math.round(weightValue * 10) / 10,
        target_weight_kg:
          goalDraft === "maintain" || !Number.isFinite(targetNumber)
            ? undefined
            : Math.round(targetNumber * 10) / 10,
      });
      toast.success("Plan updated. Your targets and macros are recalculated.");
    } catch (error) {
      const data = (error as { data?: { message?: unknown } } | null)?.data;
      setRecalcError(
        data && typeof data.message === "string"
          ? data.message
          : "Could not update your plan. Please try again.",
      );
    } finally {
      setRecalcBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate("/");
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  };

  const hasEmail = Boolean(profile?.email ?? user?.email);
  const isAdmin = useQuery(api.scanAdmin.isAdmin) === true;

  const initials =
    (profile?.name || user?.name || "TA")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "TA";

  return (
    <AppShell active="settings">
      <PageHeader
        eyebrow="Your account"
        title="Settings"
        description="Profile, plan, privacy and what ships next. Changes save to your account instantly."
        action={<PhaseChip phase={3} />}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Profile */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="clay p-6"
        >
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-clay-lavender font-display text-lg font-extrabold text-clay-cocoa">
              {initials}
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold">Profile</h2>
              <p className="text-xs text-muted-foreground">
                {profile?.email ?? user?.email ?? "No email on file"}
              </p>
            </div>
          </div>

          <form onSubmit={saveName} className="mt-5 space-y-3">
            <label htmlFor="profile-name" className="text-xs font-bold text-muted-foreground">
              Display name
            </label>
            <div className="flex gap-2">
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Ananya"
                maxLength={60}
                autoComplete="name"
              />
              <Button type="submit" disabled={savingName || name.trim() === (profile?.name ?? "")}>
                <Check className="size-4" />
                {savingName ? "Saving" : "Save"}
              </Button>
            </div>
          </form>

          <div className="mt-3 divide-y divide-border/60">
            <Row
              icon={<Globe2 className="size-4" />}
              title="Language"
              description="English now. Hindi UI is i18n-ready and lands in a later phase."
            >
              <span className="clay-pill bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                EN
              </span>
            </Row>
          </div>
        </motion.section>

        {/* Units, diet and plan recalculation */}
        <motion.section
          id="units-diet"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="clay p-6 lg:col-span-2"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Plan & preferences
              </p>
              <h2 className="mt-1 font-display text-xl font-extrabold">
                Units & diet
              </h2>
              <p className="mt-1 max-w-xl text-xs leading-5 text-muted-foreground">
                Change your goal, diet, activity or units. We recalculate your
                daily calories and macros when you save.
              </p>
            </div>
            <span className="grid size-10 place-items-center rounded-2xl bg-clay-butter text-clay-cocoa">
              <Database className="size-5" />
            </span>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Your body
              </p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Sex
                  </span>
                  <div className="mt-1.5 flex gap-2" role="group" aria-label="Sex">
                    {SEX_OPTIONS.map((option) => (
                      <ChoicePill
                        key={option.value}
                        active={sexDraft === option.value}
                        onClick={() => setSexDraft(option.value)}
                      >
                        {option.label}
                      </ChoicePill>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Age (years)
                  </span>
                  <Input
                    className="mt-1.5"
                    inputMode="numeric"
                    value={ageDraft}
                    onChange={(event) => setAgeDraft(event.target.value)}
                    placeholder="e.g. 29"
                  />
                </label>

                {unitDraft === "metric" ? (
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Height (cm)
                    </span>
                    <Input
                      className="mt-1.5"
                      inputMode="decimal"
                      value={heightInput}
                      onChange={(event) => setHeightInput(event.target.value)}
                      placeholder="e.g. 165"
                    />
                  </label>
                ) : (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Height (ft · in)
                    </span>
                    <div className="mt-1.5 flex gap-2">
                      <Input
                        inputMode="numeric"
                        value={feetInput}
                        onChange={(event) => updateFeetDraft(event.target.value)}
                        placeholder="5"
                        aria-label="Height feet"
                      />
                      <Input
                        inputMode="decimal"
                        value={inchesInput}
                        onChange={(event) => updateInchesDraft(event.target.value)}
                        placeholder="6"
                        aria-label="Height inches"
                      />
                    </div>
                  </div>
                )}

                {unitDraft === "metric" ? (
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Weight (kg)
                    </span>
                    <Input
                      className="mt-1.5"
                      inputMode="decimal"
                      value={weightInput}
                      onChange={(event) => setWeightInput(event.target.value)}
                      placeholder="e.g. 68"
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Weight (lb)
                    </span>
                    <Input
                      className="mt-1.5"
                      inputMode="decimal"
                      value={weightLbInput}
                      onChange={(event) => updateWeightLbDraft(event.target.value)}
                      placeholder="e.g. 150"
                    />
                  </label>
                )}
              </div>

              {bodySanity?.level === "ok" ? (
                <p className="mt-2 text-[11px] font-semibold text-muted-foreground">
                  BMI {bodySanity.bmi} · {formatHeight(heightValue, unitDraft)} ·{" "}
                  {formatWeight(weightValue, unitDraft)}
                </p>
              ) : null}
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Goal
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Goal">
                {GOAL_OPTIONS.map((option) => (
                  <ChoicePill
                    key={option.value}
                    active={goalDraft === option.value}
                    onClick={() => chooseGoalDraft(option.value)}
                  >
                    {option.label}
                  </ChoicePill>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Units
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Units">
                <ChoicePill
                  active={unitDraft === "metric"}
                  onClick={() => switchUnitDraft("metric")}
                >
                  Metric (kg, cm)
                </ChoicePill>
                <ChoicePill
                  active={unitDraft === "imperial"}
                  onClick={() => switchUnitDraft("imperial")}
                >
                  Imperial (lb, ft)
                </ChoicePill>
              </div>

              {goalDraft !== "maintain" ? (
                <label className="mt-3 block">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    Target weight ({unitDraft === "metric" ? "kg" : "lb"})
                    {goalDraft === "gain" ? " · optional" : ""}
                  </span>
                  <Input
                    className="mt-1.5"
                    inputMode="decimal"
                    value={targetInputValue}
                    onChange={(event) => handleTargetChange(event.target.value)}
                    placeholder={unitDraft === "metric" ? "e.g. 62" : "e.g. 136"}
                  />
                </label>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Diet
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Diet">
                {DIET_OPTIONS.map((option) => (
                  <ChoicePill
                    key={option.value}
                    active={dietDraft === option.value}
                    onClick={() => setDietDraft(option.value)}
                  >
                    {option.label}
                  </ChoicePill>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Activity
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Activity">
                {ACTIVITY_OPTIONS.map((option) => (
                  <ChoicePill
                    key={option.value}
                    active={activityDraft === option.value}
                    onClick={() => setActivityDraft(option.value)}
                  >
                    {option.label}
                  </ChoicePill>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Pace
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Pace">
                {paceOptionsFor(goalDraft).map((option) => (
                  <ChoicePill
                    key={option.value}
                    active={paceDraft === option.value}
                    onClick={() => setPaceDraft(option.value)}
                  >
                    {option.label} · {option.kgPerWeek} kg/wk
                  </ChoicePill>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                {goalDraft === "maintain"
                  ? "Pace applies when you choose to lose or build muscle."
                  : goalDraft === "gain"
                    ? "Lean gain is the default. Muscle gain is capped at 0.4 kg a week."
                    : "We cap weight loss at 0.75 kg a week."}
              </p>
            </div>
          </div>

          {plan ? (
            <p className="mt-5 rounded-2xl bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
              Current plan:{" "}
              <strong className="font-bold text-foreground">
                {formatNumber(plan.daily_calories)} kcal
              </strong>{" "}
              · {plan.protein_g} g protein ({plan.protein_per_kg ?? PROTEIN_PER_KG[plan.goal]}{" "}
              g/kg) · {plan.carbs_g} g carbs · {plan.fat_g} g fat
            </p>
          ) : null}

          {plan && plan.formula !== PLAN_VERSION ? (
            <p className="mt-3 rounded-2xl bg-clay-butter/70 p-3 text-xs leading-5 text-clay-cocoa dark:text-foreground">
              This saved plan was calculated before the latest protein defaults.
              Recalculate to apply {PROTEIN_PER_KG.maintain} g/kg for maintaining,{" "}
              {PROTEIN_PER_KG.lose} g/kg for losing and {PROTEIN_PER_KG.gain} g/kg
              for building muscle.
            </p>
          ) : null}

          {ageIssue ? (
            <p className="mt-3 rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
              {ageIssue}
            </p>
          ) : null}

          {bodyBlocked ? (
            <div className="mt-3 rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
              <p className="font-bold">{bodySanity?.message}</p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-2"
                onClick={() =>
                  switchUnitDraft(unitDraft === "metric" ? "imperial" : "metric")
                }
              >
                Switch to {unitDraft === "metric" ? "pounds and feet" : "kilograms and centimetres"}
              </Button>
            </div>
          ) : null}

          {bodyNeedsConfirm ? (
            <div className="mt-3 rounded-2xl bg-clay-butter/70 p-3 text-xs leading-5 text-clay-cocoa dark:text-foreground">
              <p className="font-bold">{bodySanity?.message}</p>
              <Button
                type="button"
                size="sm"
                className="mt-2"
                onClick={() => setBodyConfirmed(true)}
              >
                Yes, that’s right
              </Button>
            </div>
          ) : null}

          {targetIssue ? (
            <p className="mt-3 rounded-2xl bg-clay-rose/60 p-3 text-xs leading-5 text-clay-cocoa">
              {targetIssue}
            </p>
          ) : null}

          {recalcError ? (
            <p className="mt-3 rounded-2xl bg-destructive/10 p-3 text-xs font-semibold leading-5 text-destructive">
              {recalcError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              onClick={savePlanChanges}
              disabled={
                recalcBusy ||
                Boolean(targetIssue) ||
                Boolean(ageIssue) ||
                bodyBlocked ||
                bodyNeedsConfirm
              }
            >
              {recalcBusy ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Recalculating
                </>
              ) : (
                "Recalculate plan"
              )}
            </Button>
            <p className="text-[11px] leading-5 text-muted-foreground">
              Safe calorie floors and the 0.75 kg/week cap still apply.
            </p>
          </div>
        </motion.section>

        {/* Privacy + consent */}

        {/* Appearance + photo retention */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="clay p-6"
        >
          <h2 className="font-display text-lg font-extrabold">Appearance</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Warm clay in daylight, deep cocoa at night. System follows your
            phone.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {THEMES.map((option) => {
              const isActive = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  aria-pressed={isActive}
                  className={cn(
                    "clay-press flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3 text-xs font-bold",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                      : "bg-card text-muted-foreground shadow-[var(--clay-shadow-sm)]",
                  )}
                >
                  <option.icon className="size-4" />
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex items-start justify-between gap-4">
            <div className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
                <ImageOff className="size-4" />
              </span>
              <div>
                <p className="text-sm font-bold">Keep meal photos</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  Off by default: photos are deleted after analysis. Turn on to
                  keep them in your private storage.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(profile?.store_meal_images)}
              aria-label="Keep meal photos"
              onClick={() => setImageRetention(!profile?.store_meal_images)}
              className={cn(
                "relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors",
                profile?.store_meal_images
                  ? "bg-primary"
                  : "bg-[var(--clay-inset-bg)] shadow-[var(--clay-shadow-inset)]",
              )}
            >
              <span
                className={cn(
                  "absolute top-1 size-5 rounded-full bg-card shadow-sm transition-all",
                  profile?.store_meal_images ? "left-6" : "left-1",
                )}
              />
            </button>
          </div>
        </motion.section>

        {/* Privacy + consent */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="clay p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold">
              Privacy & consent
            </h2>
            <ShieldCheck className="size-5 text-primary" />
          </div>

          {hasCurrentConsent(profile) ? (
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-clay-mint/50 p-4">
              <BadgeCheck className="mt-0.5 size-5 shrink-0 text-clay-cocoa" />
              <div>
                <p className="text-sm font-bold text-clay-cocoa">
                  Consent recorded
                </p>
                <p className="mt-0.5 text-xs leading-5 text-clay-cocoa/80">
                  {profile?.consent_at
                    ? format(profile.consent_at, "d MMM yyyy")
                    : "—"}{" "}
                  · version {profile?.consent_version ?? "v1"}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl bg-muted/60 p-4">
              <p className="text-sm font-bold">India DPDP consent</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {profile?.consent_at
                  ? "Our privacy terms changed: meal photos are now sent to Google Gemini, a third-party AI provider, and deleted after analysis unless you turn on photo retention. Please confirm the new notice before your next scan."
                  : "We need your consent before a meal photo is analysed. Photos are processed by Google Gemini, a third-party AI provider, and deleted after analysis unless you turn on photo retention. You can withdraw consent by deleting your account."}
              </p>
              <ul className="mt-2 space-y-1 text-[11px] leading-5 text-muted-foreground">
                {CONSENT_POINTS.map((point) => (
                  <li key={point.title}>
                    <strong className="text-foreground">{point.title}:</strong>{" "}
                    {point.body}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={acceptConsent} disabled={consentBusy}>
                  {consentBusy ? "Recording" : "I understand & agree"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowPolicy((value) => !value)}
                >
                  {showPolicy ? "Hide summary" : "Read the summary"}
                </Button>
              </div>
            </div>
          )}

          {(showPolicy || profile?.consent_at) && (
            <div className="clay-inset mt-3 space-y-2 p-4 text-xs leading-5 text-muted-foreground">
              <p className="font-bold text-foreground">Privacy summary</p>
              <p>
                <strong className="text-foreground">What we collect:</strong>{" "}
                account email, profile and goal details, meal entries, weight
                logs, and meal photos if you scan or opt in.
              </p>
              <p>
                <strong className="text-foreground">Why:</strong> to estimate
                calories and macros, show progress, and enforce free-plan limits.
              </p>
              <p>
                <strong className="text-foreground">Who processes it:</strong>{" "}
                our backend (Convex), the Gemini vision model for scans, and
                RevenueCat for subscriptions. Keys stay server-side.
              </p>
              <p>
                <strong className="text-foreground">Retention:</strong> photos
                are deleted after analysis unless you opt in. Nutrition logs
                stay until you delete them.
              </p>
              <p>
                <strong className="text-foreground">Your rights:</strong>{" "}
                access, correction, export and erasure. Export and in-app
                deletion ship in Phase 7; until then, this summary and the
                consent record apply.
              </p>
            </div>
          )}

          <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
            Thali AI provides estimates only. It is not medical advice.
          </p>
        </motion.section>

        {/* Account + compliance actions */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.15 }}
          className="clay p-6"
        >
          <h2 className="font-display text-lg font-extrabold">Account</h2>
          <div className="mt-2 divide-y divide-border/60">
            <Row
              icon={<CircleUser className="size-4" />}
              title="Signed in as"
              description={
                profile?.email ??
                user?.email ??
                "Guest account — photo scans stay locked until you add an email"
              }
            />
            {hasEmail ? null : (
              <Row
                icon={<Mail className="size-4" />}
                title="Add your email"
                description="Guests can log meals by hand. One six-digit code unlocks AI photo scans, resets across devices and subscription support."
              >
                <Button asChild size="sm" variant="secondary" className="h-8">
                  <Link to="/auth?returnTo=%2Fsettings&upgrade=1">Add email</Link>
                </Button>
              </Row>
            )}
            {isAdmin ? (
              <Row
                icon={<Gauge className="size-4" />}
                title="Admin · scan usage"
                description="Global daily budget, cost per scan and cost per day."
              >
                <Button asChild size="sm" variant="secondary" className="h-8">
                  <Link to="/admin">Open</Link>
                </Button>
              </Row>
            ) : null}
            <Row
              icon={<CreditCard className="size-4" />}
              title="Manage subscription"
              description="RevenueCat paywall, INR pricing and restore purchases arrive in Phase 6."
            >
              <span className="clay-pill bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Phase 6
              </span>
            </Row>
            <Row
              icon={<Download className="size-4" />}
              title="Export my data"
              description="One-tap JSON export of meals, weights and profile."
            >
              <span className="clay-pill bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Phase 7
              </span>
            </Row>
            <Row
              icon={<Trash2 className="size-4" />}
              title="Delete account & data"
              description="Permanent erasure across every table, as required by the DPDP Act."
            >
              <span className="clay-pill bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Phase 7
              </span>
            </Row>
          </div>

          <Button
            variant="outline"
            onClick={handleSignOut}
            className="mt-4 w-full text-destructive"
          >
            <LogOut className="size-4" />
            Sign out
          </Button>
        </motion.section>
      </div>

      {/* Roadmap */}
      <section className="clay mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Delivery plan
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold">
              Seven phases, one thali at a time
            </h2>
          </div>
          <span className="clay-pill bg-clay-mint px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-clay-cocoa">
            Phases 1–2 shipped
          </span>
        </div>

        <ol className="mt-4 grid gap-2 sm:grid-cols-2">
          {ROADMAP.map((item) => {
            const done = item.phase <= 2;
            return (
              <li
                key={item.phase}
                className={cn(
                  "flex items-start gap-3 rounded-2xl p-3",
                  done ? "bg-clay-mint/45" : "bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-extrabold",
                    done
                      ? "bg-primary text-primary-foreground"
                      : "bg-background/70 text-muted-foreground shadow-[var(--clay-shadow-inset)]",
                  )}
                >
                  {done ? <Check className="size-3.5" /> : item.phase}
                </span>
                <div>
                  <p
                    className={cn(
                      "text-sm font-bold",
                      done ? "text-clay-cocoa" : undefined,
                    )}
                  >
                    {item.title}{" "}
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider",
                        done ? "text-clay-cocoa/70" : "text-muted-foreground",
                      )}
                    >
                      · Phase {item.phase}
                    </span>
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 text-xs leading-5",
                      done ? "text-clay-cocoa/80" : "text-muted-foreground",
                    )}
                  >
                    {item.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </AppShell>
  );
}
