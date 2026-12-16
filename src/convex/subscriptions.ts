import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { action, internalMutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { getOptionalUserId } from "./lib/access";
import {
  PRO_ENTITLEMENT_ID,
  parseRevenueCatSubscriber,
} from "../lib/billing";

/**
 * Current user's Thali Pro entitlement mirror + guest/userId metadata.
 * Returning `userId` lets the native client log into RevenueCat under the
 * exact Convex user ID so webhooks & REST sync map cleanly.
 */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return null;

    const [user, subs] = await Promise.all([
      ctx.db.get(userId),
      ctx.db
        .query("subscriptions_cache")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
    ]);

    const now = Date.now();
    const proRows = subs
      .filter((row) => row.entitlement === PRO_ENTITLEMENT_ID)
      .sort((a, b) => b.updated_at - a.updated_at);

    const activeRow = proRows.find(
      (row) =>
        row.is_active &&
        (row.expires_at === undefined || row.expires_at > now),
    );
    const latestRow = activeRow ?? proRows[0] ?? null;
    const isPro = Boolean(activeRow);

    return {
      userId: String(userId),
      is_guest: Boolean(user?.isAnonymous),
      is_pro: isPro,
      entitlement: PRO_ENTITLEMENT_ID,
      period_type: latestRow?.period_type,
      product_id: latestRow?.product_id,
      expires_at: latestRow?.expires_at,
      is_trial: latestRow?.is_trial,
      will_renew: latestRow?.will_renew,
      source: latestRow?.source,
      updated_at: latestRow?.updated_at ?? null,
    };
  },
});

export const upsertFromRevenueCat = internalMutation({
  args: {
    appUserId: v.string(),
    entitlement: v.string(),
    is_active: v.boolean(),
    product_id: v.optional(v.string()),
    period_type: v.optional(
      v.union(v.literal("monthly"), v.literal("annual")),
    ),
    expires_at: v.optional(v.number()),
    is_trial: v.optional(v.boolean()),
    will_renew: v.optional(v.boolean()),
    source: v.union(v.literal("revenuecat"), v.literal("manual")),
    raw_payload: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<
    | { applied: false; reason: "invalid_user_id" | "unknown_user" }
    | { applied: true; userId: string }
  > => {
    const userId = ctx.db.normalizeId("users", args.appUserId);
    if (!userId) {
      return { applied: false as const, reason: "invalid_user_id" as const };
    }
    const user = await ctx.db.get(userId);
    if (!user) {
      return { applied: false as const, reason: "unknown_user" as const };
    }

    const existingRows = await ctx.db
      .query("subscriptions_cache")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const existing = existingRows.find(
      (row) => row.entitlement === args.entitlement,
    );

    const doc = {
      userId,
      entitlement: args.entitlement,
      is_active: args.is_active,
      product_id: args.product_id,
      period_type: args.period_type,
      expires_at: args.expires_at,
      is_trial: args.is_trial,
      will_renew: args.will_renew,
      source: args.source,
      raw_payload: args.raw_payload?.slice(0, 4000),
      updated_at: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, doc);
    } else {
      await ctx.db.insert("subscriptions_cache", doc);
    }

    return { applied: true as const, userId: String(userId) };
  },
});

/**
 * Queries RevenueCat REST v1 for the authenticated user and refreshes
 * `subscriptions_cache`. Used right after a purchase or Restore purchases tap
 * so server gating updates immediately without trusting client claims.
 */
export const syncFromRevenueCat = action({
  args: {},
  handler: async (
    ctx,
  ): Promise<
    | {
        synced: false;
        reason:
          | "unauthenticated"
          | "server_not_configured"
          | "upstream_error"
          | "invalid_payload";
      }
    | { synced: true; is_active: boolean }
  > => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return { synced: false as const, reason: "unauthenticated" as const };
    }

    const secretKey = (process.env.REVENUECAT_SECRET_API_KEY ?? "").trim();
    if (!secretKey) {
      return {
        synced: false as const,
        reason: "server_not_configured" as const,
      };
    }

    const appUserId = String(userId);
    const response = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
          Accept: "application/json",
        },
      },
    );

    if (!response.ok) {
      return { synced: false as const, reason: "upstream_error" as const };
    }

    const json = (await response.json()) as unknown;
    const normalized = parseRevenueCatSubscriber(json, appUserId);
    if (!normalized) {
      return { synced: false as const, reason: "invalid_payload" as const };
    }

    await ctx.runMutation(internal.subscriptions.upsertFromRevenueCat, {
      appUserId: normalized.appUserId,
      entitlement: normalized.entitlement,
      is_active: normalized.is_active,
      product_id: normalized.product_id,
      period_type: normalized.period_type,
      expires_at: normalized.expires_at,
      is_trial: normalized.is_trial,
      will_renew: normalized.will_renew,
      source: "revenuecat",
    });

    return {
      synced: true as const,
      is_active: normalized.is_active,
    };
  },
});
