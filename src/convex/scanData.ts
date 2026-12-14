import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { hasActivePro, requireUserId } from "./lib/access";
import {
  countSuccessfulScansToday,
  istDateKey,
  quotaState,
} from "../lib/quota";

/**
 * Server-side helpers for the analyze-meal action.
 *
 * These are `internal*` functions: not callable from the browser. The action
 * resolves the caller from the session and passes the id down explicitly, so
 * no user id ever arrives from a client.
 */

export const currentUserId = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await requireUserId(ctx);
  },
});

/**
 * A guest (anonymous) account has `isAnonymous: true` and no email.
 * Temporary: guest scans are allowed while Resend email OTP is being wired.
 * Set `REQUIRE_EMAIL_FOR_SCANS=true` (or restore the unconditional check) once
 * email verification is active in production.
 */
function isGuestBlockedFromScans(
  user: { isAnonymous?: boolean; email?: string } | null,
): boolean {
  const requireEmail =
    (process.env.REQUIRE_EMAIL_FOR_SCANS ?? "").trim().toLowerCase() === "true";
  if (!requireEmail) return false;
  return user?.isAnonymous === true || !user?.email;
}

export const setupFor = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    const user = await ctx.db.get(userId);

    return {
      // Unknown diet means no filtering rather than hiding visible food.
      dietType: profile?.diet_type ?? "non_vegetarian",
      storeMealImages: profile?.store_meal_images === true,
      isPro: await hasActivePro(ctx, userId),
      isGuest: isGuestBlockedFromScans(user),
      // DPDP: no photo is analysed before consent is recorded for this version.
      consentVersion: profile?.consent_version ?? null,
      hasConsent: Boolean(profile?.consent_at),
    };
  },
});

export const quotaFor = internalQuery({
  args: { userId: v.id("users"), now: v.number() },
  handler: async (ctx, { userId, now }) => {
    const dateKey = istDateKey(now);
    const rows = await ctx.db
      .query("scans_usage")
      .withIndex("by_user_date", (q) =>
        q.eq("userId", userId).eq("date_key", dateKey),
      )
      .collect();
    const user = await ctx.db.get(userId);
    const used = countSuccessfulScansToday(rows, dateKey);
    return quotaState({
      used,
      isPro: await hasActivePro(ctx, userId),
      now,
      isGuest: isGuestBlockedFromScans(user),
    });
  },
});

/**
 * Model calls made today across every account — the deployment-wide AI budget.
 * Bounded by `limit` so the query stays cheap even on a busy day.
 */
export const globalScansToday = internalQuery({
  args: { dateKey: v.string(), limit: v.number() },
  handler: async (ctx, { dateKey, limit }) => {
    const rows = await ctx.db
      .query("scans_usage")
      .withIndex("by_date", (q) => q.eq("date_key", dateKey))
      .take(Math.max(1, Math.min(limit, 2000)));
    return rows.length;
  },
});

/** Attempt timestamps inside a rolling window, used for the hourly rate limit. */
export const recentScanTimes = internalQuery({
  args: { userId: v.id("users"), since: v.number() },
  handler: async (ctx, { userId, since }) => {
    const rows = await ctx.db
      .query("scans_usage")
      .withIndex("by_user_created", (q) =>
        q.eq("userId", userId).gt("created_at", since),
      )
      .collect();
    return rows.map((row) => row.created_at);
  },
});

export const cachedResult = internalQuery({
  args: { cacheKey: v.string() },
  handler: async (ctx, { cacheKey }) => {
    const row = await ctx.db
      .query("scan_cache")
      .withIndex("by_cache_key", (q) => q.eq("cache_key", cacheKey))
      .first();
    return row ? row.result_json : null;
  },
});

/** Every reference row, read once per scan and matched in memory. */
export const referenceFoods = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("food_reference").collect();
    return rows.map((row) => ({
      name: row.name,
      aliases: row.aliases,
      per_100g: { calories: row.per_100g.calories },
      default_portion: { grams: row.default_portion.grams },
      kcal_range: row.kcal_range ?? null,
    }));
  },
});

export const recordScan = internalMutation({
  args: {
    userId: v.id("users"),
    status: v.union(
      v.literal("success"),
      v.literal("failed"),
      v.literal("rejected"),
    ),
    imageHash: v.string(),
    model: v.optional(v.string()),
    usedFallback: v.optional(v.boolean()),
    promptTokens: v.optional(v.number()),
    outputTokens: v.optional(v.number()),
    costUsd: v.optional(v.number()),
    latencyMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("scans_usage", {
      userId: args.userId,
      date_key: istDateKey(Date.now()),
      status: args.status,
      image_hash: args.imageHash,
      model: args.model,
      used_fallback: args.usedFallback,
      prompt_tokens: args.promptTokens,
      output_tokens: args.outputTokens,
      cost_usd: args.costUsd,
      latency_ms: args.latencyMs,
      created_at: Date.now(),
    });
    return null;
  },
});

export const cacheResult = internalMutation({
  args: {
    imageHash: v.string(),
    cacheKey: v.string(),
    resultJson: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("scan_cache")
      .withIndex("by_cache_key", (q) => q.eq("cache_key", args.cacheKey))
      .first();
    if (existing) return existing._id;

    return await ctx.db.insert("scan_cache", {
      image_hash: args.imageHash,
      cache_key: args.cacheKey,
      result_json: args.resultJson,
      created_at: Date.now(),
    });
  },
});
