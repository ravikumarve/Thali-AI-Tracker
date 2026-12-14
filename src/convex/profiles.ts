import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import {
  MAX_AGE,
  MAX_HEIGHT_CM,
  MAX_WEIGHT_KG,
  MIN_AGE,
  MIN_HEIGHT_CM,
  MIN_WEIGHT_KG,
} from "../lib/nutrition";
import { getOptionalUserId, requireUserId } from "./lib/access";
import {
  activityValidator,
  dietTypeValidator,
  goalValidator,
  languageValidator,
  paceValidator,
  reminderFrequencyValidator,
  sexValidator,
  unitSystemValidator,
} from "./schema";

/**
 * Profile access is always scoped to the session user. Every read filters
 * by `userId`, every write resolves the row from `userId` — never from a
 * client-supplied document id.
 */

import { CONSENT_VERSION } from "../lib/consent";

export async function ensureProfileDoc(ctx: MutationCtx, userId: Id<"users">) {
  const existing = await ctx.db
    .query("profiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  if (existing) return existing;

  const authUser = await ctx.db.get(userId);
  const now = Date.now();
  const profileId = await ctx.db.insert("profiles", {
    userId,
    name: authUser?.name,
    email: authUser?.email,
    language: "en",
    unit_system: "metric",
    // DPDP-friendly default: photos are deleted right after analysis.
    store_meal_images: false,
    createdAt: now,
    updatedAt: now,
  });
  const created = await ctx.db.get(profileId);
  if (!created) throw new Error("Profile could not be created.");
  return created;
}

/**
 * Returns the signed-in user's profile, or null when signed out. Returning null
 * (instead of throwing) keeps sign-out transitions from crashing a mounted
 * screen; no data is ever returned without a matching session user.
 */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return null;
    return await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
  },
});

/** Idempotent — safe to call on every authenticated app load. */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const profile = await ensureProfileDoc(ctx, userId);
    return profile._id;
  },
});

/** Records India DPDP consent; versioned so policy changes can re-prompt. */
export const recordConsent = mutation({
  args: { accepted: v.boolean() },
  handler: async (ctx, { accepted }) => {
    const userId = await requireUserId(ctx);
    const profile = await ensureProfileDoc(ctx, userId);
    await ctx.db.patch(profile._id, {
      consent_version: accepted ? CONSENT_VERSION : undefined,
      consent_at: accepted ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
    return { consentVersion: accepted ? CONSENT_VERSION : null };
  },
});

export const updateName = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const userId = await requireUserId(ctx);
    const profile = await ensureProfileDoc(ctx, userId);
    const trimmed = name.trim().slice(0, 60);
    await ctx.db.patch(profile._id, {
      name: trimmed.length > 0 ? trimmed : undefined,
      updatedAt: Date.now(),
    });
    return { name: trimmed };
  },
});

type ProfilePatch = Partial<
  Omit<Doc<"profiles">, "_id" | "_creationTime" | "userId">
>;

/**
 * Saves one onboarding step at a time. Partial answers are allowed so the
 * wizard can resume; final validation happens in the plan mutation.
 */
export const saveOnboardingStep = mutation({
  args: {
    goal: v.optional(goalValidator),
    sex: v.optional(sexValidator),
    age: v.optional(v.number()),
    height_cm: v.optional(v.number()),
    weight_kg: v.optional(v.number()),
    target_weight_kg: v.optional(v.number()),
    activity_level: v.optional(activityValidator),
    diet_type: v.optional(dietTypeValidator),
    pace: v.optional(paceValidator),
    unit_system: v.optional(unitSystemValidator),
    onboarding_step: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);

    if (
      args.age !== undefined &&
      (!Number.isFinite(args.age) || args.age < MIN_AGE || args.age > MAX_AGE)
    ) {
      throw new ConvexError({
        code: "INVALID_AGE",
        message:
          "Thali AI is built for adults aged 18 to 100. Please check your age.",
      });
    }
    if (
      args.height_cm !== undefined &&
      (!Number.isFinite(args.height_cm) ||
        args.height_cm < MIN_HEIGHT_CM ||
        args.height_cm > MAX_HEIGHT_CM)
    ) {
      throw new ConvexError({
        code: "INVALID_HEIGHT",
        message: "That height looks outside the range we can plan for.",
      });
    }
    if (
      args.weight_kg !== undefined &&
      (!Number.isFinite(args.weight_kg) ||
        args.weight_kg < MIN_WEIGHT_KG ||
        args.weight_kg > MAX_WEIGHT_KG)
    ) {
      throw new ConvexError({
        code: "INVALID_WEIGHT",
        message: "That weight looks outside the range we can plan for.",
      });
    }

    const profile = await ensureProfileDoc(ctx, userId);
    const patch: ProfilePatch = { updatedAt: Date.now() };

    if (args.goal !== undefined) patch.goal = args.goal;
    if (args.sex !== undefined) patch.sex = args.sex;
    if (args.age !== undefined) patch.age = Math.round(args.age);
    if (args.height_cm !== undefined) patch.height_cm = args.height_cm;
    if (args.weight_kg !== undefined) patch.weight_kg = args.weight_kg;
    if (args.target_weight_kg !== undefined)
      patch.target_weight_kg = args.target_weight_kg;
    if (args.activity_level !== undefined)
      patch.activity_level = args.activity_level;
    if (args.diet_type !== undefined) patch.diet_type = args.diet_type;
    if (args.pace !== undefined) patch.pace = args.pace;
    if (args.unit_system !== undefined)
      patch.unit_system = args.unit_system;
    if (args.onboarding_step !== undefined)
      patch.onboarding_step = Math.max(0, Math.round(args.onboarding_step));

    await ctx.db.patch(profile._id, patch);
    return { ok: true as const };
  },
});

export const updatePreferences = mutation({
  args: {
    language: v.optional(languageValidator),
    unit_system: v.optional(unitSystemValidator),
    store_meal_images: v.optional(v.boolean()),
    reminder_enabled: v.optional(v.boolean()),
    reminder_frequency: v.optional(reminderFrequencyValidator),
    reminder_hour: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const profile = await ensureProfileDoc(ctx, userId);
    const clampedHour =
      args.reminder_hour !== undefined && Number.isFinite(args.reminder_hour)
        ? Math.min(23, Math.max(0, Math.round(args.reminder_hour)))
        : undefined;
    await ctx.db.patch(profile._id, {
      ...(args.language !== undefined ? { language: args.language } : {}),
      ...(args.unit_system !== undefined
        ? { unit_system: args.unit_system }
        : {}),
      ...(args.store_meal_images !== undefined
        ? { store_meal_images: args.store_meal_images }
        : {}),
      ...(args.reminder_enabled !== undefined
        ? { reminder_enabled: args.reminder_enabled }
        : {}),
      ...(args.reminder_frequency !== undefined
        ? { reminder_frequency: args.reminder_frequency }
        : {}),
      ...(clampedHour !== undefined ? { reminder_hour: clampedHour } : {}),
      updatedAt: Date.now(),
    });
    return null;
  },
});
