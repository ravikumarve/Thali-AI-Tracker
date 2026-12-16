import { query } from "./_generated/server";
import { getOptionalUserId } from "./lib/access";
import { isAdminUser, parseAdminEmails } from "../lib/admin";
import { PRO_ENTITLEMENT_ID, summarizeFunnelCounts } from "../lib/billing";
import { istDateKey, nextIstMidnight } from "../lib/quota";
import {
  globalBudgetState,
  resolveGlobalDailyCap,
  resolveTokenPrices,
  roundUsd,
} from "../lib/scan-cost";
import { resolveModels } from "./lib/gemini";

/**
 * Read-only scan telemetry for the people running the deployment.
 *
 * Access is decided server-side: a user is an admin when `users.role` is
 * "admin" or their email is listed in the `ADMIN_EMAILS` deployment variable
 * (comma separated). With neither set, nobody is an admin — the safe default.
 *
 * The rows never expose who scanned what: only cost, tokens, model, status and
 * latency per scan, plus per-day totals.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 7;
const MAX_ROWS = 2000;
const RECENT_LIMIT = 15;

async function resolveAdmin(ctx: Parameters<typeof getOptionalUserId>[0]) {
  const userId = await getOptionalUserId(ctx);
  if (userId === null) return null;
  const user = await ctx.db.get(userId);
  if (!user) return null;
  const allowList = parseAdminEmails(process.env.ADMIN_EMAILS);
  if (!isAdminUser(user, allowList)) return null;
  return { userId, email: user.email?.trim().toLowerCase() ?? null };
}

/** Cheap flag so Settings can show the admin link only to admins. */
export const isAdmin = query({
  args: {},
  handler: async (ctx) => {
    return (await resolveAdmin(ctx)) !== null;
  },
});

export const usage = query({
  args: {},
  handler: async (ctx) => {
    const admin = await resolveAdmin(ctx);
    if (!admin) return null;

    const now = Date.now();
    const todayKey = istDateKey(now);
    const windowStart = now - WINDOW_DAYS * DAY_MS;

    const [rows, subRows, eventRows] = await Promise.all([
      ctx.db
        .query("scans_usage")
        .withIndex("by_created", (q) => q.gt("created_at", windowStart))
        .order("desc")
        .take(MAX_ROWS),
      ctx.db.query("subscriptions_cache").take(MAX_ROWS),
      ctx.db
        .query("analytics_events")
        .withIndex("by_created", (q) => q.gt("created_at", windowStart))
        .take(MAX_ROWS),
    ]);

    const activeSubs = subRows.filter(
      (sub) =>
        sub.is_active &&
        sub.entitlement === PRO_ENTITLEMENT_ID &&
        (sub.expires_at === undefined || sub.expires_at > now),
    );
    const subscriptions = {
      active_pro: activeSubs.length,
      trial_count: activeSubs.filter((sub) => sub.is_trial === true).length,
      annual_count: activeSubs.filter((sub) => sub.period_type === "annual")
        .length,
      monthly_count: activeSubs.filter((sub) => sub.period_type === "monthly")
        .length,
    };
    const funnel = summarizeFunnelCounts(eventRows);

    const todayRows = rows.filter((row) => row.date_key === todayKey);
    const cap = resolveGlobalDailyCap(process.env.GLOBAL_DAILY_SCAN_CAP);
    const budget = globalBudgetState({
      used: todayRows.length,
      cap,
      dateKey: todayKey,
    });

    const costOf = (list: typeof rows) =>
      roundUsd(list.reduce((sum, row) => sum + (row.cost_usd ?? 0), 0));

    // Per-day buckets, newest first, from the rows already in memory.
    const buckets = new Map<
      string,
      { scans: number; successes: number; cost: number }
    >();
    for (const row of rows) {
      const bucket = buckets.get(row.date_key) ?? {
        scans: 0,
        successes: 0,
        cost: 0,
      };
      bucket.scans += 1;
      if (row.status === "success") bucket.successes += 1;
      bucket.cost += row.cost_usd ?? 0;
      buckets.set(row.date_key, bucket);
    }
    const days = [...buckets.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([dateKey, bucket]) => ({
        date_key: dateKey,
        scans: bucket.scans,
        successes: bucket.successes,
        cost_usd: roundUsd(bucket.cost),
        avg_cost_usd: bucket.scans > 0 ? roundUsd(bucket.cost / bucket.scans) : 0,
      }));

    const usable = todayRows.filter((row) => (row.cost_usd ?? 0) > 0);
    const prices = resolveTokenPrices({
      PRICE_IN_PER_M: process.env.PRICE_IN_PER_M,
      PRICE_OUT_PER_M: process.env.PRICE_OUT_PER_M,
    });
    const models = resolveModels({
      GEMINI_MODEL: process.env.GEMINI_MODEL,
      GEMINI_FALLBACK_MODEL: process.env.GEMINI_FALLBACK_MODEL,
    });

    return {
      admin_email: admin.email ?? null,
      today: {
        date_key: todayKey,
        scans: budget.used,
        cap: budget.cap,
        remaining: budget.remaining,
        exhausted: budget.exhausted,
        resets_at: nextIstMidnight(now),
        successes: todayRows.filter((row) => row.status === "success").length,
        failures: todayRows.filter((row) => row.status === "failed").length,
        rejected: todayRows.filter((row) => row.status === "rejected").length,
        cost_usd: costOf(todayRows),
        avg_cost_usd:
          usable.length > 0 ? costOf(todayRows) / Math.max(usable.length, 1) : 0,
        prompt_tokens: todayRows.reduce(
          (sum, row) => sum + (row.prompt_tokens ?? 0),
          0,
        ),
        output_tokens: todayRows.reduce(
          (sum, row) => sum + (row.output_tokens ?? 0),
          0,
        ),
      },
      days,
      recent: rows.slice(0, RECENT_LIMIT).map((row) => ({
        id: row._id,
        created_at: row.created_at,
        model: row.model ?? null,
        used_fallback: row.used_fallback === true,
        status: row.status,
        prompt_tokens: row.prompt_tokens ?? null,
        output_tokens: row.output_tokens ?? null,
        cost_usd: row.cost_usd ?? null,
        latency_ms: row.latency_ms ?? null,
      })),
      prices,
      models,
      subscriptions,
      funnel,
      window_days: WINDOW_DAYS,
    };
  },
});
