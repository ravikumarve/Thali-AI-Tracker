import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { MAX_WEIGHT_KG, MIN_WEIGHT_KG } from "../lib/nutrition";
import {
  computeStreaks,
  summarizeCaloriesWindow,
  summarizeWeightTrend,
} from "../lib/progress";
import { istDateKey } from "../lib/quota";
import { sanitizeText } from "../lib/scan";
import { getOptionalUserId, getOwnedDoc, requireUserId } from "./lib/access";
import { ensureProfileDoc } from "./profiles";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MEALS_HISTORY_LIMIT = 500;
const WEIGHT_HISTORY_LIMIT = 120;

/**
 * Progress summary for the signed-in user: 7/30-day calorie & macro series,
 * logging streaks, and weight trend. Never accepts a `userId` argument.
 */
export const summary = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return null;

    const windowDays = args.days === 30 ? 30 : 7;
    const now = Date.now();

    const [meals, weightLogs, activeGoals] = await Promise.all([
      ctx.db
        .query("meals")
        .withIndex("by_user_eaten", (q) => q.eq("userId", userId))
        .order("desc")
        .take(MEALS_HISTORY_LIMIT),
      ctx.db
        .query("weight_logs")
        .withIndex("by_user_logged", (q) => q.eq("userId", userId))
        .order("desc")
        .take(WEIGHT_HISTORY_LIMIT),
      ctx.db
        .query("goals")
        .withIndex("by_user_active", (q) =>
          q.eq("userId", userId).eq("is_active", true),
        )
        .collect(),
    ]);

    const activeGoal = activeGoals[0] ?? null;
    const calories = summarizeCaloriesWindow(meals, windowDays, now);
    const streak = computeStreaks(
      meals.map((meal) => meal.date_key),
      now,
    );
    const weight = summarizeWeightTrend(
      weightLogs,
      activeGoal?.target_weight_kg ?? null,
    );

    const recentWeights = weightLogs.slice(0, 10).map((row) => ({
      _id: row._id,
      date_key: row.date_key,
      weight_kg: row.weight_kg,
      note: row.note ?? null,
      logged_at: row.logged_at,
    }));

    return {
      windowDays,
      calories,
      streak,
      weight,
      recentWeights,
      targetCalories: activeGoal?.daily_calories ?? null,
      targetWeightKg: activeGoal?.target_weight_kg ?? null,
    };
  },
});

/** Logs or updates a weigh-in for one IST date; syncs today's profile weight. */
export const logWeight = mutation({
  args: {
    weight_kg: v.number(),
    note: v.optional(v.string()),
    date_key: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (
      !Number.isFinite(args.weight_kg) ||
      args.weight_kg < MIN_WEIGHT_KG ||
      args.weight_kg > MAX_WEIGHT_KG
    ) {
      throw new ConvexError({
        code: "INVALID_WEIGHT",
        message: `Enter a weight between ${MIN_WEIGHT_KG} and ${MAX_WEIGHT_KG} kg.`,
      });
    }

    const now = Date.now();
    const todayKey = istDateKey(now);
    const dateKey =
      args.date_key && DATE_KEY_PATTERN.test(args.date_key)
        ? args.date_key
        : todayKey;
    const roundedKg = Math.round(args.weight_kg * 10) / 10;
    const cleanNote = sanitizeText(args.note, 120) || undefined;

    const existing = await ctx.db
      .query("weight_logs")
      .withIndex("by_user_date", (q) =>
        q.eq("userId", userId).eq("date_key", dateKey),
      )
      .first();

    let id = existing?._id;
    if (existing) {
      await ctx.db.patch(existing._id, {
        weight_kg: roundedKg,
        note: cleanNote,
        logged_at: now,
      });
    } else {
      id = await ctx.db.insert("weight_logs", {
        userId,
        date_key: dateKey,
        weight_kg: roundedKg,
        note: cleanNote,
        logged_at: now,
      });
    }

    if (dateKey === todayKey) {
      const profile = await ensureProfileDoc(ctx, userId);
      await ctx.db.patch(profile._id, {
        weight_kg: roundedKg,
        updatedAt: now,
      });
    }

    return { id, date_key: dateKey, weight_kg: roundedKg };
  },
});

/** Deletes one owned weigh-in entry. */
export const removeWeight = mutation({
  args: { weight_log_id: v.id("weight_logs") },
  handler: async (ctx, { weight_log_id }) => {
    await getOwnedDoc(ctx, "weight_logs", weight_log_id);
    await ctx.db.delete(weight_log_id);
    return { removed: true as const };
  },
});
