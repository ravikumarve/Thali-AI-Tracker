import { AppShell } from "@/components/app/app-shell";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { mealSlotEmoji, mealSlotLabel } from "@/lib/meals";
import { dietLabel, formatNumber, goalLabel, kgToLb } from "@/lib/onboarding";
import { EMPTY_TOTALS, type ScanMacros } from "@/lib/scan";
import { cn } from "@/lib/utils";
import { MACRO_META } from "@/theme/tokens";
import { useMutation, useQuery } from "convex/react";
import { format, isSameDay, subDays } from "date-fns";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Camera,
  Flame,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

function PlanRing({ consumed, target }: { consumed: number; target: number }) {
  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  const progress = target > 0 ? Math.min(consumed / target, 1) : 0;
  const hasProgress = progress > 0;
  // Cap dot rides at the tip of the arc; -90° is applied by the SVG, so the
  // arc starts at the top and only exists once something is logged.
  const capAngle = progress * 2 * Math.PI;
  const capX = 90 + radius * Math.cos(capAngle);
  const capY = 90 + radius * Math.sin(capAngle);
  // A slim arc leaves more of the soft track showing, so an untouched day
  // reads as an empty ring rather than a filled one.
  const strokeWidth = 13;

  return (
    <div className="relative grid place-items-center">
      <svg viewBox="0 0 180 180" className="size-40 -rotate-90 sm:size-44">
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="var(--clay-track)"
          strokeWidth={strokeWidth}
        />
        {hasProgress ? (
          <>
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference * progress} ${circumference}`}
            />
            <circle cx={capX} cy={capY} r="4.5" fill="var(--primary)" />
          </>
        ) : null}
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-4xl font-extrabold leading-none tabular-nums">
          {formatNumber(consumed)}
        </p>
        <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          of {formatNumber(target)} kcal
        </p>
      </div>
    </div>
  );
}

function MacroBar({
  label,
  consumed,
  target,
  color,
}: {
  label: string;
  consumed: number;
  target: number;
  color: string;
}) {
  const percent = target > 0 ? Math.min((consumed / target) * 100, 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs font-bold">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatNumber(consumed)} / {formatNumber(target)} g
        </span>
      </div>
      <div className="flex h-2.5 items-center gap-1.5">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ background: color }}
          aria-hidden
        />
        <span className="clay-track h-2.5 flex-1 overflow-hidden rounded-full">
          <span
            className="block h-full rounded-full transition-[width] duration-500"
            style={{ width: `${percent}%`, background: color }}
          />
        </span>
      </div>
    </div>
  );
}

export default function Today() {
  const { user } = useAuth();
  const profile = useQuery(api.profiles.mine);
  const plan = useQuery(api.goals.active);
  const day = useQuery(api.meals.forToday);
  const removeMeal = useMutation(api.meals.remove);
  const [deleting, setDeleting] = useState<string | null>(null);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => subDays(new Date(), 6 - index)),
    [],
  );

  const firstName =
    profile?.name?.trim().split(/\s+/)[0] ||
    user?.name?.trim().split(/\s+/)[0];

  const consumed: ScanMacros = day?.totals ?? EMPTY_TOTALS;
  const target = plan?.daily_calories ?? 0;

  const macroTargets = plan
    ? {
        protein: plan.protein_g,
        carbs: plan.carbs_g,
        fat: plan.fat_g,
      }
    : null;

  const targetWeightLabel =
    plan &&
    plan.goal !== "maintain" &&
    plan.target_weight_kg !== undefined
      ? `${formatNumber(
          profile?.unit_system === "imperial"
            ? kgToLb(plan.target_weight_kg)
            : plan.target_weight_kg,
        )} ${profile?.unit_system === "imperial" ? "lb" : "kg"}`
      : null;

  const handleDelete = async (mealId: Id<"meals">, title: string) => {
    setDeleting(mealId);
    try {
      await removeMeal({ meal_id: mealId });
      toast.success(`${title} removed from today.`);
    } catch {
      toast.error("Could not delete that meal. Please try again.");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <AppShell active="today">
      <PageHeader
        eyebrow={format(new Date(), "EEEE, d MMMM")}
        title={`Namaste${firstName ? `, ${firstName}` : ""} 🪔`}
        description="Scan a thali, fix any dish, and watch today's ring fill up."
        action={
          plan ? (
            <span className="clay-pill bg-clay-mint px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-clay-cocoa dark:text-foreground">
              {goalLabel(plan.goal)}
            </span>
          ) : null
        }
      />

      {/* Date strip */}
      <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1">
        {days.map((day_) => {
          const isToday = isSameDay(day_, new Date());
          return (
            <div
              key={day_.toISOString()}
              className={cn(
                "clay-press flex min-w-[3.4rem] flex-col items-center gap-0.5 rounded-2xl px-3 py-2",
                isToday
                  ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                  : "bg-card text-muted-foreground shadow-[var(--clay-shadow-sm)]",
              )}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {format(day_, "EEE")}
              </span>
              <span className="font-display text-lg font-extrabold leading-none">
                {format(day_, "d")}
              </span>
              <span
                className={cn(
                  "mt-1 size-1.5 rounded-full",
                  isToday ? "bg-primary-foreground" : "bg-foreground/15",
                )}
              />
            </div>
          );
        })}
      </div>

      <div className="grid gap-5 md:grid-cols-[1.15fr_1fr]">
        {/* Plan card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
          className="clay-lg relative overflow-hidden p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Daily plan
              </p>
              <h2 className="mt-1 font-display text-xl font-extrabold">
                Your thali budget
              </h2>
            </div>
            <Link
              to="/settings"
              className="clay-pill bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              Edit plan
            </Link>
          </div>

          {plan && macroTargets ? (
            <>
              <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
                <PlanRing consumed={consumed.calories} target={target} />
                <div className="w-full flex-1 space-y-3">
                  {MACRO_META.map((macro) => (
                    <MacroBar
                      key={macro.key}
                      label={macro.label}
                      consumed={consumed[`${macro.key}_g` as keyof ScanMacros]}
                      target={macroTargets[macro.key]}
                      color={macro.color}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {profile?.diet_type ? (
                  <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    {dietLabel(profile.diet_type)}
                  </span>
                ) : null}
                {plan.weekly_rate_kg ? (
                  <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    {plan.weekly_rate_kg} kg a week
                  </span>
                ) : (
                  <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    Steady maintenance
                  </span>
                )}
                {targetWeightLabel ? (
                  <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    Target {targetWeightLabel}
                  </span>
                ) : null}
                <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                  Fibre {plan.fiber_g} g
                </span>
              </div>

              <p className="mt-4 flex items-start gap-2 rounded-2xl bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
                {consumed.calories === 0
                  ? `Nothing logged yet today. ${formatNumber(
                      target,
                    )} kcal is your target — three free scans a day are included.`
                  : `${formatNumber(
                      target - consumed.calories,
                    )} kcal left of today's plan. Values are estimates, adjust any dish you scanned.`}
              </p>
            </>
          ) : (
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-muted/60 p-4">
              <Loader2 className="size-5 animate-spin text-primary" />
              <p className="text-xs font-semibold text-muted-foreground">
                Loading your plan…
              </p>
            </div>
          )}
        </motion.section>

        {/* Today's meals */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.2, 0.8, 0.2, 1] }}
          className="clay-lg flex flex-col p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Today
              </p>
              <h2 className="mt-1 font-display text-xl font-extrabold">
                Meals & snacks
              </h2>
            </div>
            <span className="grid size-10 place-items-center rounded-2xl bg-clay-mint text-clay-cocoa dark:text-foreground">
              <Utensils className="size-5" />
            </span>
          </div>

          {!day ? (
            <div className="clay-inset mt-4 flex flex-1 items-center justify-center gap-2 px-5 py-8">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span className="text-xs font-semibold text-muted-foreground">
                Loading today's meals…
              </span>
            </div>
          ) : day.meals.length === 0 ? (
            <div className="clay-inset mt-4 flex flex-1 flex-col items-center justify-center gap-2 px-5 py-8 text-center">
              <span className="text-3xl" aria-hidden>
                🍽️
              </span>
              <p className="font-display text-base font-bold">
                No meals logged yet
              </p>
              <p className="max-w-[16rem] text-xs leading-5 text-muted-foreground">
                Photograph your thali and each dish lands here with calories,
                protein, carbs and fat.
              </p>
            </div>
          ) : (
            <ul className="mt-4 flex-1 space-y-2">
              {day.meals.map((meal) => (
                <li
                  key={meal._id}
                  className="rounded-[1.25rem] bg-card p-3 shadow-[var(--clay-shadow-sm)]"
                >
                  <div className="flex items-start gap-2">
                    <span className="text-lg" aria-hidden>
                      {mealSlotEmoji(meal.slot)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">
                        {mealSlotLabel(meal.slot)} · {meal.title}
                      </p>
                      <p className="text-[10px] font-semibold text-muted-foreground">
                        {format(new Date(meal.eaten_at), "h:mm a")} ·{" "}
                        {meal.item_count} item{meal.item_count === 1 ? "" : "s"}
                      </p>
                    </div>
                    <p className="shrink-0 font-display text-sm font-extrabold tabular-nums">
                      {formatNumber(meal.calories)} kcal
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDelete(meal._id, meal.title)}
                      disabled={deleting === meal._id}
                      aria-label={`Delete ${meal.title}`}
                      className="clay-press grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-destructive disabled:opacity-50"
                    >
                      {deleting === meal._id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 truncate text-[10px] font-semibold text-muted-foreground">
                    {meal.items.map((item) => item.name).join(" · ")}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2 text-[10px] font-bold text-muted-foreground">
                    <span>P {Math.round(meal.protein_g)} g</span>
                    <span>C {Math.round(meal.carbs_g)} g</span>
                    <span>F {Math.round(meal.fat_g)} g</span>
                    <span>Fibre {Math.round(meal.fiber_g)} g</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex gap-2">
            <Button asChild className="flex-1">
              <Link to="/scan">
                <Camera className="size-4" />
                Scan a meal
              </Link>
            </Button>
            <Button asChild variant="secondary" className="flex-1">
              <Link to="/scan">
                <Plus className="size-4" />
                Log by text
              </Link>
            </Button>
          </div>
        </motion.section>
      </div>

      {/* What's next */}
      <section className="clay mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Shipping in order
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold">
              What lands next
            </h2>
          </div>
          <span className="clay-pill inline-flex items-center gap-1.5 bg-clay-rose px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-clay-cocoa dark:text-foreground">
            <Flame className="size-3.5" />
            Phases 1–3 done
          </span>
        </div>

        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            {
              phase: 4,
              title: "Indian food catalogue",
              body: "300+ dishes, Hinglish text and voice logging, favourites and offline logs.",
            },
            {
              phase: 5,
              title: "Progress",
              body: "Weight trends, 7 and 30-day charts, streaks and weekly reminders.",
            },
            {
              phase: 6,
              title: "Thali Pro",
              body: "RevenueCat billing in INR, unlimited scans and the paywall after onboarding.",
            },
          ].map((item) => (
            <li key={item.phase} className="clay-inset rounded-2xl p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Phase {item.phase}
              </p>
              <p className="mt-1 font-display text-sm font-bold">{item.title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {item.body}
              </p>
            </li>
          ))}
        </ol>

        <Link
          to="/settings"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-primary-ink hover:underline"
        >
          Recalculate or change your plan in settings
          <ArrowRight className="size-4" />
        </Link>
      </section>

      <p className="mt-5 text-center text-[11px] leading-5 text-muted-foreground">
        Thali AI gives estimates for general wellness only. It is not medical
        advice, diagnosis or treatment.
      </p>
    </AppShell>
  );
}
