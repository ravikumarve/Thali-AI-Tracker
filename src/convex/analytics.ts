import { v } from "convex/values";
import { internalMutation, mutation } from "./_generated/server";
import { getOptionalUserId } from "./lib/access";
import { isAnalyticsEventName } from "../lib/billing";

/**
 * Lightweight conversion & paywall telemetry (zero PII, zero photo data).
 */
export const track = mutation({
  args: {
    event: v.string(),
    source: v.optional(v.string()),
    plan_id: v.optional(v.string()),
    meta_json: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!isAnalyticsEventName(args.event)) return null;
    const userId = await getOptionalUserId(ctx);
    return ctx.db.insert("analytics_events", {
      userId: userId ?? undefined,
      event: args.event,
      source: args.source?.slice(0, 40),
      plan_id: args.plan_id?.slice(0, 40),
      meta_json: args.meta_json?.slice(0, 500),
      created_at: Date.now(),
    });
  },
});

export const recordServerEvent = internalMutation({
  args: {
    appUserId: v.string(),
    event: v.string(),
    source: v.optional(v.string()),
    plan_id: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!isAnalyticsEventName(args.event)) return null;
    const userId = ctx.db.normalizeId("users", args.appUserId);
    return ctx.db.insert("analytics_events", {
      userId: userId ?? undefined,
      event: args.event,
      source: args.source?.slice(0, 40),
      plan_id: args.plan_id?.slice(0, 40),
      created_at: Date.now(),
    });
  },
});
