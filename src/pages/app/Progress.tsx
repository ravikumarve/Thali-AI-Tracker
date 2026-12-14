import { AppShell } from "@/components/app/app-shell";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { formatDateKey } from "@/lib/meals";
import { MAX_WEIGHT_KG, MIN_WEIGHT_KG } from "@/lib/nutrition";
import { formatNumber } from "@/lib/onboarding";
import { syncLocalReminder, type ReminderFrequency } from "@/lib/reminders";
import {
  formatWeight,
  roundForInput,
  toDisplayWeight,
  typedWeightToKg,
  weightInputValue,
  weightUnitLabel,
} from "@/lib/units";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  Bell,
  Flame,
  Loader2,
  Plus,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

const REMINDER_HOURS = [
  { hour: 8, label: "8:00 AM" },
  { hour: 20, label: "8:00 PM" },
] as const;

function formatSignedDelta(deltaKg: number, unit: "metric" | "imperial"): string {
  const display = toDisplayWeight(Math.abs(deltaKg), unit);
  const rounded = roundForInput(display);
  const sign = deltaKg > 0 ? "+" : deltaKg < 0 ? "−" : "";
  return `${sign}${rounded} ${weightUnitLabel(unit)}`;
}

export default function Progress() {
  const { user } = useAuth();
  const profile = useQuery(api.profiles.mine);
  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const summary = useQuery(api.progress.summary, { days: windowDays });

  const logWeight = useMutation(api.progress.logWeight);
  const removeWeight = useMutation(api.progress.removeWeight);
  const updatePreferences = useMutation(api.profiles.updatePreferences);

  const unit = profile?.unit_system ?? "metric";
  const weightUnit = weightUnitLabel(unit);

  const defaultWeightText = useMemo(() => {
    const baseKg = summary?.weight.latestKg ?? profile?.weight_kg;
    return baseKg ? weightInputValue(baseKg, unit) : "";
  }, [summary?.weight.latestKg, profile?.weight_kg, unit]);

  const [weightDraft, setWeightDraft] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [savingWeight, setSavingWeight] = useState(false);
  const [deletingId, setDeletingId] = useState<Id<"weight_logs"> | null>(null);
  const [savingReminder, setSavingReminder] = useState(false);

  const weightText = weightDraft ?? defaultWeightText;

  const reminderEnabled = profile?.reminder_enabled === true;
  const reminderFrequency: ReminderFrequency =
    profile?.reminder_frequency === "daily" ? "daily" : "weekly";
  const reminderHour = profile?.reminder_hour ?? 8;

  const handleLogWeight = async (event: React.FormEvent) => {
    event.preventDefault();
    const kg = typedWeightToKg(weightText, unit);
    if (!Number.isFinite(kg) || kg < MIN_WEIGHT_KG || kg > MAX_WEIGHT_KG) {
      const minLabel = formatWeight(MIN_WEIGHT_KG, unit);
      const maxLabel = formatWeight(MAX_WEIGHT_KG, unit);
      toast.error(`Enter a weight between ${minLabel} and ${maxLabel}.`);
      return;
    }

    setSavingWeight(true);
    try {
      await logWeight({
        weight_kg: kg,
        note: note.trim() || undefined,
      });
      setWeightDraft(null);
      setNote("");
      toast.success(`Logged ${formatWeight(kg, unit)} for today.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not log weight.",
      );
    } finally {
      setSavingWeight(false);
    }
  };

  const handleRemoveWeight = async (id: Id<"weight_logs">) => {
    setDeletingId(id);
    try {
      await removeWeight({ weight_log_id: id });
      toast.success("Weigh-in removed.");
    } catch {
      toast.error("Could not remove that weigh-in.");
    } finally {
      setDeletingId(null);
    }
  };

  const saveReminderSettings = async (next: {
    enabled: boolean;
    frequency: ReminderFrequency;
    hour: number;
  }) => {
    setSavingReminder(true);
    try {
      await updatePreferences({
        reminder_enabled: next.enabled,
        reminder_frequency: next.frequency,
        reminder_hour: next.hour,
      });
      const result = await syncLocalReminder(next);
      if (result.permissionDenied) {
        toast.info(
          "Preference saved. Allow notifications in Android settings to receive alerts.",
        );
      } else if (next.enabled) {
        toast.success(
          next.frequency === "weekly"
            ? "Weekly Sunday reminder saved."
            : "Daily reminder saved.",
        );
      } else {
        toast.success("Reminders turned off.");
      }
    } catch {
      toast.error("Could not update reminder settings.");
    } finally {
      setSavingReminder(false);
    }
  };

  const calorieChartData = useMemo(() => {
    if (!summary) return [];
    return summary.calories.series.map((day, idx) => ({
      ...day,
      axisLabel:
        windowDays === 7
          ? day.shortLabel
          : idx === 0 || idx === 14 || idx === 29
            ? day.label
            : "",
    }));
  }, [summary, windowDays]);

  const weightChartData = useMemo(() => {
    if (!summary) return [];
    return summary.weight.points.map((point) => ({
      ...point,
      displayWeight: roundForInput(toDisplayWeight(point.weightKg, unit)),
    }));
  }, [summary, unit]);

  const targetDisplayWeight = summary?.targetWeightKg
    ? roundForInput(toDisplayWeight(summary.targetWeightKg, unit))
    : null;

  const streak = summary?.streak;
  const latestKg = summary?.weight.latestKg ?? profile?.weight_kg ?? null;
  const avgCalories = summary?.calories.averageCalories ?? null;

  return (
    <AppShell active="progress">
      <PageHeader
        eyebrow="Trends, not guilt"
        title="Progress"
        description="Track your weight, calorie consistency and logging streak over time."
      />

      {/* Top stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="clay p-5"
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              Current streak
            </p>
            <span className="grid size-9 place-items-center rounded-xl bg-clay-rose text-clay-cocoa">
              <Flame className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-4xl font-extrabold leading-none tabular-nums">
            {streak?.current ?? 0}
            <span className="ml-1.5 text-sm font-bold text-muted-foreground">
              {(streak?.current ?? 0) === 1 ? "day" : "days"}
            </span>
          </p>
          <p className="mt-2 text-xs font-semibold text-muted-foreground">
            {streak && streak.longest > 0
              ? `Best streak: ${streak.longest} day${streak.longest === 1 ? "" : "s"}`
              : "Log a meal today to start your streak"}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="clay p-5"
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              Latest weight
            </p>
            <span className="grid size-9 place-items-center rounded-xl bg-clay-sky text-clay-cocoa">
              <Scale className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-4xl font-extrabold leading-none tabular-nums">
            {latestKg !== null
              ? roundForInput(toDisplayWeight(latestKg, unit))
              : "—"}
            <span className="ml-1.5 text-sm font-bold text-muted-foreground">
              {weightUnit}
            </span>
          </p>
          <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
            {summary?.weight.changeKg !== null &&
            summary?.weight.changeKg !== undefined &&
            summary.weight.points.length >= 2 ? (
              <>
                {summary.weight.changeKg <= 0 ? (
                  <TrendingDown className="size-3.5 text-primary" />
                ) : (
                  <TrendingUp className="size-3.5 text-primary" />
                )}
                {formatSignedDelta(summary.weight.changeKg, unit)} since first log
              </>
            ) : targetDisplayWeight !== null ? (
              `Target: ${targetDisplayWeight} ${weightUnit}`
            ) : (
              "Add your first weigh-in below"
            )}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          className="clay p-5"
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              {windowDays}-day average
            </p>
            <span className="grid size-9 place-items-center rounded-xl bg-clay-butter text-clay-cocoa">
              <Trophy className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-4xl font-extrabold leading-none tabular-nums">
            {avgCalories !== null ? formatNumber(avgCalories) : "—"}
            <span className="ml-1.5 text-sm font-bold text-muted-foreground">
              kcal
            </span>
          </p>
          <p className="mt-2 text-xs font-semibold text-muted-foreground">
            {summary && summary.calories.loggedDays > 0
              ? `Across ${summary.calories.loggedDays} logged day${summary.calories.loggedDays === 1 ? "" : "s"}`
              : "No meals logged in this window"}
          </p>
        </motion.div>
      </div>

      {/* Calories chart (7 or 30 days) */}
      <section className="clay mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Last {windowDays} days
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold">
              Calories logged
            </h2>
          </div>

          <div
            className="inline-flex rounded-full bg-muted p-1"
            role="group"
            aria-label="Chart range"
          >
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                aria-pressed={windowDays === days}
                className={cn(
                  "clay-press rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                  windowDays === days
                    ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {days} days
              </button>
            ))}
          </div>
        </div>

        {summary === undefined ? (
          <div className="flex h-52 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="mt-5 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={calorieChartData}
                margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="axisLabel"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  contentStyle={{
                    borderRadius: "1rem",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--foreground)",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [`${formatNumber(Number(value))} kcal`, "Calories"]}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.label ?? ""
                  }
                />
                {summary.targetCalories ? (
                  <ReferenceLine
                    y={summary.targetCalories}
                    stroke="var(--primary)"
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                  />
                ) : null}
                <Bar
                  dataKey="calories"
                  fill="var(--primary)"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={windowDays === 7 ? 32 : 12}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {summary?.calories.averageMacros ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-4 text-xs font-bold">
            <span className="text-muted-foreground">
              Daily avg macros (logged days):
            </span>
            <div className="flex flex-wrap gap-2">
              <span className="clay-pill bg-clay-mint px-3 py-1 text-clay-cocoa">
                Protein {summary.calories.averageMacros.protein_g} g
              </span>
              <span className="clay-pill bg-clay-butter px-3 py-1 text-clay-cocoa">
                Carbs {summary.calories.averageMacros.carbs_g} g
              </span>
              <span className="clay-pill bg-clay-rose px-3 py-1 text-clay-cocoa">
                Fat {summary.calories.averageMacros.fat_g} g
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-center text-xs text-muted-foreground">
            {summary?.targetCalories
              ? `Dashed line marks your ${formatNumber(summary.targetCalories)} kcal target.`
              : "Scan or log a meal to see your daily calorie bars fill in."}
          </p>
        )}
      </section>

      {/* Weight log & trend */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <section className="clay p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Weight trend
              </p>
              <h2 className="mt-1 font-display text-xl font-extrabold">
                Scale over time
              </h2>
            </div>
            {targetDisplayWeight !== null ? (
              <span className="clay-pill bg-clay-mint px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-clay-cocoa">
                Goal {targetDisplayWeight} {weightUnit}
              </span>
            ) : null}
          </div>

          {weightChartData.length === 0 ? (
            <div className="clay-inset mt-5 rounded-2xl p-6 text-center">
              <Scale className="mx-auto size-7 text-muted-foreground" />
              <p className="mt-2 font-display text-base font-extrabold">
                No weigh-ins logged yet
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Log your weight on the right to start plotting your trendline.
              </p>
            </div>
          ) : (
            <div className="mt-5 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={weightChartData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis
                    domain={["dataMin - 1", "dataMax + 1"]}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "1rem",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--card)",
                      color: "var(--foreground)",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [`${value} ${weightUnit}`, "Weight"]}
                  />
                  {targetDisplayWeight !== null ? (
                    <ReferenceLine
                      y={targetDisplayWeight}
                      stroke="var(--clay-leaf)"
                      strokeDasharray="4 4"
                    />
                  ) : null}
                  <Line
                    type="monotone"
                    dataKey="displayWeight"
                    stroke="var(--primary)"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "var(--primary)" }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="clay p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Today’s weigh-in
          </p>
          <h2 className="mt-1 font-display text-xl font-extrabold">
            Log weight
          </h2>

          <form onSubmit={handleLogWeight} className="mt-4 space-y-3">
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Input
                type="number"
                step="0.1"
                inputMode="decimal"
                value={weightText}
                onChange={(event) => setWeightDraft(event.target.value)}
                placeholder={`Weight in ${weightUnit}`}
                aria-label={`Weight in ${weightUnit}`}
              />
              <Button type="submit" disabled={savingWeight}>
                {savingWeight ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Log
              </Button>
            </div>
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Optional note (e.g. Morning fasted)"
              maxLength={120}
              aria-label="Weigh-in note"
            />
          </form>

          {summary && summary.recentWeights.length > 0 ? (
            <ul className="mt-4 divide-y divide-border/60">
              {summary.recentWeights.slice(0, 5).map((entry) => (
                <li
                  key={entry._id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold">
                      {formatWeight(entry.weight_kg, unit)}{" "}
                      <span className="font-semibold text-muted-foreground">
                        · {formatDateKey(entry.date_key)}
                      </span>
                    </p>
                    {entry.note ? (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {entry.note}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveWeight(entry._id)}
                    disabled={deletingId === entry._id}
                    aria-label={`Delete weigh-in for ${formatDateKey(entry.date_key)}`}
                    className="clay-press grid size-8 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-destructive disabled:opacity-40"
                  >
                    {deletingId === entry._id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>

      {/* Opt-in reminders */}
      <section className="clay mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-clay-lavender text-clay-cocoa">
              <Bell className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold">
                Check-in reminders
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                Optional local reminders on your phone — no spam, turn off anytime.
              </p>
            </div>
          </div>

          <Switch
            checked={reminderEnabled}
            disabled={savingReminder || !profile}
            aria-label="Enable check-in reminders"
            onCheckedChange={(checked) =>
              void saveReminderSettings({
                enabled: checked,
                frequency: reminderFrequency,
                hour: reminderHour,
              })
            }
          />
        </div>

        {reminderEnabled ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/50 pt-4">
            {(
              [
                { value: "weekly", label: "Weekly (Sundays)" },
                { value: "daily", label: "Daily" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={savingReminder}
                onClick={() =>
                  void saveReminderSettings({
                    enabled: true,
                    frequency: option.value,
                    hour: reminderHour,
                  })
                }
                aria-pressed={reminderFrequency === option.value}
                className={cn(
                  "clay-press clay-pill border px-3 py-1.5 text-xs font-bold",
                  reminderFrequency === option.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border/70 bg-muted/80 text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}

            <div className="ml-auto flex gap-2">
              {REMINDER_HOURS.map((slot) => (
                <button
                  key={slot.hour}
                  type="button"
                  disabled={savingReminder}
                  onClick={() =>
                    void saveReminderSettings({
                      enabled: true,
                      frequency: reminderFrequency,
                      hour: slot.hour,
                    })
                  }
                  aria-pressed={reminderHour === slot.hour}
                  className={cn(
                    "clay-press clay-pill border px-3 py-1.5 text-xs font-bold",
                    reminderHour === slot.hour
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border/70 bg-muted/80 text-foreground",
                  )}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <p className="mt-5 text-center text-[11px] leading-5 text-muted-foreground">
        {user?.name ? `${user.name}, ` : ""}weight trends are informational.
        Talk to a doctor or dietitian before changing your diet.
      </p>
    </AppShell>
  );
}
