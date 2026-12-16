import { AppShell } from "@/components/app/app-shell";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { formatUsd } from "@/lib/scan-cost";
import { useQuery } from "convex/react";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { Link } from "react-router";

/**
 * Admin-only view of AI scan usage: today's global budget, cost per scan and
 * cost per day. The query itself decides whether the caller may see this, so a
 * non-admin who types /admin just gets the "not available" card.
 */

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="clay p-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export default function Admin() {
  const usage = useQuery(api.scanAdmin.usage);

  if (usage === undefined) {
    return (
      <AppShell active="settings">
        <div className="grid min-h-[50vh] place-items-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      </AppShell>
    );
  }

  if (usage === null) {
    return (
      <AppShell active="settings">
        <PageHeader
          eyebrow="Admin"
          title="Scan usage is restricted"
          description="This page is only available to deployment admins."
        />
        <section className="clay p-6 text-center">
          <ShieldAlert className="mx-auto size-8 text-primary" />
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Add your account email to the{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
              ADMIN_EMAILS
            </code>{" "}
            deployment variable to see scan counts and AI spend.
          </p>
          <Button asChild variant="secondary" className="mt-4">
            <Link to="/settings">
              <ArrowLeft className="size-4" /> Back to settings
            </Link>
          </Button>
        </section>
      </AppShell>
    );
  }

  const { today, days, recent, prices, models, subscriptions, funnel } = usage;
  const budgetPercent =
    today.cap > 0 ? Math.min((today.scans / today.cap) * 100, 100) : 100;
  const conversions = funnel.trial_started + funnel.purchase_completed;

  return (
    <AppShell active="settings">
      <PageHeader
        eyebrow="Admin"
        title="AI scan usage"
        description="Counts, tokens and estimated cost for photo scans across the whole deployment."
        action={
          <Button asChild size="sm" variant="secondary" className="h-9">
            <Link to="/settings">
              <ArrowLeft className="size-4" /> Settings
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Scans today"
          value={`${today.scans} / ${today.cap}`}
          hint={`${today.remaining} left · resets at midnight IST`}
        />
        <Stat
          label="Cost today"
          value={formatUsd(today.cost_usd)}
          hint={`${formatUsd(today.avg_cost_usd)} average per scan`}
        />
        <Stat
          label="Tokens today"
          value={`${today.prompt_tokens.toLocaleString("en-IN")} in`}
          hint={`${today.output_tokens.toLocaleString("en-IN")} out`}
        />
        <Stat
          label="Outcomes"
          value={`${today.successes} saved`}
          hint={`${today.failures} failed · ${today.rejected} retakes`}
        />
      </div>

      <section className="clay mt-5 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">
            Global daily budget
          </h2>
          <span
            className={
              today.exhausted
                ? "text-xs font-bold text-destructive"
                : "text-xs font-bold text-muted-foreground"
            }
          >
            {today.exhausted ? "Scanning paused" : "Scanning open"}
          </span>
        </div>
        <div className="clay-track mt-3 h-3 overflow-hidden rounded-full">
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${budgetPercent}%` }}
          />
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
          Set by GLOBAL_DAILY_SCAN_CAP. Per-user limits (three successful scans a
          day, 30 an hour) still apply on top of this.
        </p>
      </section>

      <section className="mt-5">
        <h2 className="mb-3 font-display text-lg font-extrabold">
          Subscriptions &amp; paywall funnel · last {usage.window_days} days
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Active Pro"
            value={String(subscriptions.active_pro)}
            hint={`${subscriptions.trial_count} trials · ${subscriptions.annual_count} annual · ${subscriptions.monthly_count} monthly`}
          />
          <Stat
            label="Scan limit hits"
            value={String(funnel.scan_limit_hit)}
            hint="Users who hit 3 free scans"
          />
          <Stat
            label="Paywall views"
            value={String(funnel.paywall_viewed)}
            hint={`${funnel.purchase_restored} restore attempts`}
          />
          <Stat
            label="Trials &amp; purchases"
            value={String(conversions)}
            hint={`${funnel.conversion_pct}% of paywall views`}
          />
        </div>
      </section>

      <section className="clay mt-5 overflow-hidden">
        <div className="border-b border-border/60 px-5 py-4">
          <h2 className="font-display text-lg font-extrabold">
            Cost per day · last {usage.window_days} days
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th className="px-5 py-2">Day (IST)</th>
                <th className="px-3 py-2">Scans</th>
                <th className="px-3 py-2">Saved</th>
                <th className="px-3 py-2">Cost</th>
                <th className="px-5 py-2">Per scan</th>
              </tr>
            </thead>
            <tbody className="font-semibold tabular-nums">
              {days.length === 0 ? (
                <tr>
                  <td className="px-5 py-4 text-muted-foreground" colSpan={5}>
                    No scans recorded yet.
                  </td>
                </tr>
              ) : (
                days.map((day) => (
                  <tr key={day.date_key} className="border-t border-border/40">
                    <td className="px-5 py-2">{day.date_key}</td>
                    <td className="px-3 py-2">{day.scans}</td>
                    <td className="px-3 py-2">{day.successes}</td>
                    <td className="px-3 py-2">{formatUsd(day.cost_usd)}</td>
                    <td className="px-5 py-2">{formatUsd(day.avg_cost_usd)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="clay mt-5 overflow-hidden">
        <div className="border-b border-border/60 px-5 py-4">
          <h2 className="font-display text-lg font-extrabold">Recent scans</h2>
          <p className="mt-1 text-[11px] text-muted-foreground">
            No user details are shown here — only model, tokens, cost and
            latency.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th className="px-5 py-2">When</th>
                <th className="px-3 py-2">Model</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Tokens</th>
                <th className="px-3 py-2">Cost</th>
                <th className="px-5 py-2">Latency</th>
              </tr>
            </thead>
            <tbody className="font-semibold tabular-nums">
              {recent.length === 0 ? (
                <tr>
                  <td className="px-5 py-4 text-muted-foreground" colSpan={6}>
                    Nothing yet.
                  </td>
                </tr>
              ) : (
                recent.map((row) => (
                  <tr key={row.id} className="border-t border-border/40">
                    <td className="px-5 py-2 whitespace-nowrap">
                      {formatDistanceToNow(row.created_at, {
                        addSuffix: true,
                      })}
                    </td>
                    <td className="px-3 py-2">
                      {row.model ?? "—"}
                      {row.used_fallback ? (
                        <span className="ml-1 text-[10px] font-bold text-primary">
                          fallback
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{row.status}</td>
                    <td className="px-3 py-2">
                      {row.prompt_tokens ?? "—"} / {row.output_tokens ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      {row.cost_usd == null ? "—" : formatUsd(row.cost_usd)}
                    </td>
                    <td className="px-5 py-2">
                      {row.latency_ms == null
                        ? "—"
                        : `${(row.latency_ms / 1000).toFixed(1)} s`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
        Prices come from PRICE_IN_PER_M / PRICE_OUT_PER_M (currently{" "}
        {formatUsd(prices.inputPerMillion)} and{" "}
        {formatUsd(prices.outputPerMillion)} per million tokens). Models:{" "}
        {models.primary}
        {models.fallback ? ` → ${models.fallback}` : " (no fallback set)"}.
        Signed in as {usage.admin_email ?? "an admin account"}.
      </p>
    </AppShell>
  );
}
