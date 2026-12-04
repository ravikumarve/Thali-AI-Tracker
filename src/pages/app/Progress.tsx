import { AppShell } from "@/components/app/app-shell";
import { PageHeader, PhaseChip } from "@/components/app/page-header";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { weightUnitLabel } from "@/lib/units";
import { useQuery } from "convex/react";
import { format, subDays } from "date-fns";
import { motion } from "framer-motion";
import { Flame, LineChart, Scale, Trophy } from "lucide-react";
import { useMemo } from "react";

const BAR_HEIGHTS = [38, 52, 30, 46, 60, 34, 44];

export default function Progress() {
  const { user } = useAuth();
  const profile = useQuery(api.profiles.mine);
  const weightUnit = weightUnitLabel(profile?.unit_system ?? "metric");
  const week = useMemo(
    () => Array.from({ length: 7 }, (_, i) => subDays(new Date(), 6 - i)),
    [],
  );

  return (
    <AppShell active="progress">
      <PageHeader
        eyebrow="Trends, not guilt"
        title="Progress"
        description="Weight logs, 7/30-day charts and your logging streak arrive in Phase 5."
        action={<PhaseChip phase={5} />}
      />

      <div className="grid gap-5 md:grid-cols-3">
        {[
          {
            icon: Flame,
            label: "Current streak",
            value: "0",
            unit: "days",
            tint: "bg-clay-rose",
          },
          {
            icon: Scale,
            label: "Latest weight",
            value: "—",
            unit: weightUnit,
            tint: "bg-clay-sky",
          },
          {
            icon: Trophy,
            label: "Weekly average",
            value: "—",
            unit: "kcal",
            tint: "bg-clay-butter",
          },
        ].map((stat) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="clay p-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                {stat.label}
              </p>
              <span
                className={`grid size-9 place-items-center rounded-xl text-clay-cocoa ${stat.tint}`}
              >
                <stat.icon className="size-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-4xl font-extrabold leading-none">
              {stat.value}
              <span className="ml-1 text-sm font-bold text-muted-foreground">
                {stat.unit}
              </span>
            </p>
          </motion.div>
        ))}
      </div>

      <div className="clay mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Last 7 days
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold">
              Calories logged
            </h2>
          </div>
          <span className="clay-pill inline-flex items-center gap-1.5 bg-muted px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <LineChart className="size-3.5" />
            Sample layout
          </span>
        </div>

        <div className="mt-6 flex h-44 items-end justify-between gap-2 sm:gap-4">
          {week.map((day, index) => (
            <div key={day.toISOString()} className="flex flex-1 flex-col items-center gap-2">
              <div className="flex h-full w-full items-end">
                <div
                  className="w-full rounded-2xl bg-muted shadow-[var(--clay-shadow-inset)]"
                  style={{ height: `${BAR_HEIGHTS[index]}%` }}
                  aria-hidden
                />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {format(day, "EEEEE")}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Bars are placeholders until meal logging ships. Your real data stays
          private to your account.
        </p>
      </div>

      <div className="clay mt-5 flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-extrabold">
            Weigh-in reminders
          </h2>
          <p className="mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            Weekly nudges, streak celebrations and a Sunday summary are part of
            Phase 5. Notifications stay optional and can be turned off.
          </p>
        </div>
        <span className="clay-pill self-start bg-clay-lavender px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-clay-cocoa">
          Opt-in only
        </span>
      </div>

      <p className="mt-5 text-center text-[11px] leading-5 text-muted-foreground">
        {user?.name ? `${user.name}, ` : ""}weight trends are informational.
        Talk to a doctor or dietitian before changing your diet.
      </p>
    </AppShell>
  );
}
