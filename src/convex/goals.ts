import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import {
  checkBody,
  calculatePlan,
  PLAN_VERSION,
  type NutritionPlan,
} from "../lib/nutrition";
import { ensureProfileDoc } from "./profiles";
import { getOptionalUserId, requireUserId } from "./lib/access";
import {
  activityValidator,
  dietTypeValidator,
  goalValidator,
  paceValidator,
  sexValidator,
  unitSystemValidator,
} from "./schema";

/**
 * All goal reads and writes are derived from the session. No function accepts
 * a `userId` argument, so one account can never address another's plan.
 */

async function deactivateAndInsertGoal(
  ctx: MutationCtx,
  userId: Id<"users">,
  goal: "lose" | "maintain" | "gain",
  plan: NutritionPlan,
) {
  const activeGoals = await ctx.db
    .query("goals")
    .withIndex("by_user_active", (q) =>
      q.eq("userId", userId).eq("is_active", true),
    )
    .collect();

  for (const existing of activeGoals) {
    await ctx.db.patch(existing._id, { is_active: false });
  }

  return await ctx.db.insert("goals", {
    userId,
    goal,
    daily_calories: plan.dailyCalories,
    protein_g: plan.protein_g,
    carbs_g: plan.carbs_g,
    fat_g: plan.fat_g,
    fiber_g: plan.fiber_g,
    target_weight_kg: plan.targetWeightKg,
    maintenance_calories: plan.maintenanceCalories,
    bmr: plan.bmr,
    weekly_rate_kg: plan.paceKgPerWeek,
    daily_adjustment: plan.adjustment,
    protein_per_kg: plan.proteinPerKg,
    formula: PLAN_VERSION,
    is_active: true,
    created_at: Date.now(),
  });
}

/** The signed-in user's active plan, or null when signed out / not onboarded. */
export const active = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return null;
    const plan = await ctx.db
      .query("goals")
      .withIndex("by_user_active", (q) =>
        q.eq("userId", userId).eq("is_active", true),
      )
      .order("desc")
      .first();
    return plan ?? null;
  },
});

/** Final onboarding save: validates, stores the plan and completes onboarding. */
export const save = mutation({
  args: {
    goal: goalValidator,
    sex: sexValidator,
    age: v.number(),
    height_cm: v.number(),
    weight_kg: v.number(),
    target_weight_kg: v.optional(v.number()),
    activity_level: activityValidator,
    diet_type: dietTypeValidator,
    pace: paceValidator,
    unit_system: unitSystemValidator,
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const profile = await ensureProfileDoc(ctx, userId);

    const outcome = calculatePlan({
      sex: args.sex,
      age: args.age,
      heightCm: args.height_cm,
      weightKg: args.weight_kg,
      targetWeightKg: args.target_weight_kg,
      goal: args.goal,
      activityLevel: args.activity_level,
      dietType: args.diet_type,
      pace: args.pace,
    });

    if (!outcome.ok) {
      throw new ConvexError({
        code: outcome.reason,
        message: outcome.message,
      });
    }

    const goalId = await deactivateAndInsertGoal(
      ctx,
      userId,
      args.goal,
      outcome.plan,
    );

    const now = Date.now();
    await ctx.db.patch(profile._id, {
      goal: args.goal,
      sex: args.sex,
      age: Math.round(args.age),
      height_cm: args.height_cm,
      weight_kg: args.weight_kg,
      target_weight_kg: args.target_weight_kg,
      activity_level: args.activity_level,
      diet_type: args.diet_type,
      pace: args.pace,
      unit_system: args.unit_system,
      onboarded_at: profile.onboarded_at ?? now,
      updatedAt: now,
    });

    return { goalId, plan: outcome.plan };
  },
});

/** Settings edit: re-derives the plan from stored profile fields. */
export const recalculate = mutation({
  args: {
    goal: v.optional(goalValidator),
    diet_type: v.optional(dietTypeValidator),
    activity_level: v.optional(activityValidator),
    unit_system: v.optional(unitSystemValidator),
    target_weight_kg: v.optional(v.number()),
    pace: v.optional(paceValidator),
    // Editable body fields, always sent in metric.
    sex: v.optional(sexValidator),
    age: v.optional(v.number()),
    height_cm: v.optional(v.number()),
    weight_kg: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const profile = await ensureProfileDoc(ctx, userId);

    const sex = args.sex ?? profile.sex;
    const age = args.age !== undefined ? Math.round(args.age) : profile.age;
    const heightCm = args.height_cm ?? profile.height_cm;
    const weightKg = args.weight_kg ?? profile.weight_kg;

    if (
      !sex ||
      age === undefined ||
      heightCm === undefined ||
      weightKg === undefined
    ) {
      throw new ConvexError({
        code: "ONBOARDING_INCOMPLETE",
        message: "Finish onboarding before changing your plan.",
      });
    }

    // Same unit-mistake guard as onboarding, enforced on the server too.
    const body = checkBody({ heightCm, weightKg });
    if (body.level === "block") {
      throw new ConvexError({
        code: "IMPLAUSIBLE_BODY",
        message: body.message ?? "Please check your height and weight.",
      });
    }

    const goal = args.goal ?? profile.goal ?? "maintain";
    const dietType = args.diet_type ?? profile.diet_type ?? "vegetarian";
    const activityLevel =
      args.activity_level ?? profile.activity_level ?? "moderate";
    const pace = args.pace ?? profile.pace ?? "steady";
    const targetWeightKg =
      goal === "maintain"
        ? undefined
        : (args.target_weight_kg ?? profile.target_weight_kg ?? undefined);

    const outcome = calculatePlan({
      sex,
      age,
      heightCm,
      weightKg,
      targetWeightKg,
      goal,
      activityLevel,
      dietType,
      pace,
    });

    if (!outcome.ok) {
      throw new ConvexError({
        code: outcome.reason,
        message: outcome.message,
      });
    }

    const goalId = await deactivateAndInsertGoal(
      ctx,
      userId,
      goal,
      outcome.plan,
    );

    await ctx.db.patch(profile._id, {
      goal,
      diet_type: dietType,
      activity_level: activityLevel,
      unit_system: args.unit_system ?? profile.unit_system ?? "metric",
      target_weight_kg: targetWeightKg,
      pace,
      sex,
      age,
      height_cm: heightCm,
      weight_kg: weightKg,
      updatedAt: Date.now(),
    });

    return { goalId, plan: outcome.plan };
  },
});
