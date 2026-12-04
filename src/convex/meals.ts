import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { istDateKey } from "../lib/quota";
import {
  SCAN_LIMITS,
  clampNumber,
  sanitizeText,
  sumMacros,
  type PortionUnit,
  type ScanItem,
  type ScanMacros,
} from "../lib/scan";
import { getOptionalUserId, requireUserId } from "./lib/access";
import {
  mealSlotValidator,
  mealSourceValidator,
  portionUnitValidator,
} from "./schema";

/**
 * Meal log access control: the user comes from the session, every row carries
 * `userId`, and every write re-derives totals on the server. A forged meal id
 * is rejected before anything is deleted.
 */

const itemInputValidator = v.object({
  name: v.string(),
  local_name: v.optional(v.string()),
  portion_value: v.number(),
  portion_unit: portionUnitValidator,
  grams: v.number(),
  calories: v.number(),
  protein_g: v.number(),
  carbs_g: v.number(),
  fat_g: v.number(),
  fiber_g: v.number(),
  confidence: v.optional(v.number()),
  flagged: v.optional(v.boolean()),
  reference_note: v.optional(v.string()),
});

function sanitizeItem(input: {
  name: string;
  local_name?: string;
  portion_value: number;
  portion_unit: PortionUnit;
  grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  confidence?: number;
  flagged?: boolean;
  reference_note?: string;
}): ScanItem {
  return {
    name: sanitizeText(input.name, 64),
    local_name: sanitizeText(input.local_name, 64) || null,
    // A gram/ml portion is an absolute weight ("200 g dal"), not a count of
    // katoris, so it gets its own ceiling.
    portion_value:
      Math.round(
        clampNumber(
          input.portion_value,
          input.portion_unit === "gram" || input.portion_unit === "ml"
            ? 1
            : SCAN_LIMITS.portionValue.min,
          input.portion_unit === "gram" || input.portion_unit === "ml"
            ? 2000
            : SCAN_LIMITS.portionValue.max,
        ) * 10,
      ) / 10,
    portion_unit: input.portion_unit,
    grams: Math.round(
      clampNumber(
        input.grams,
        SCAN_LIMITS.gramsPerItem.min,
        SCAN_LIMITS.gramsPerItem.max,
      ) * 10,
    ) / 10,
    calories: Math.round(
      clampNumber(
        input.calories,
        SCAN_LIMITS.caloriesPerItem.min,
        SCAN_LIMITS.caloriesPerItem.max,
      ),
    ),
    protein_g: Math.round(
      clampNumber(input.protein_g, 0, SCAN_LIMITS.macroGrams.max) * 10,
    ) / 10,
    carbs_g: Math.round(
      clampNumber(input.carbs_g, 0, SCAN_LIMITS.macroGrams.max) * 10,
    ) / 10,
    fat_g: Math.round(
      clampNumber(input.fat_g, 0, SCAN_LIMITS.macroGrams.max) * 10,
    ) / 10,
    fiber_g: Math.round(
      clampNumber(input.fiber_g, 0, SCAN_LIMITS.fiberGrams.max) * 10,
    ) / 10,
    confidence: Math.round(clampNumber(input.confidence ?? 1, 0, 1) * 100) / 100,
    flagged: input.flagged === true,
    reference_note: sanitizeText(input.reference_note, 120) || null,
  };
}

function mealTitle(items: ScanItem[]): string {
  const first = items[0]?.name ?? "Meal";
  if (items.length <= 1) return first;
  return `${first} + ${items.length - 1} more`;
}

/** Today's meals for the signed-in user, in IST. Null when signed out. */
export const forToday = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return null;

    const dateKey = istDateKey(Date.now());
    const meals = await ctx.db
      .query("meals")
      .withIndex("by_user_date", (q) =>
        q.eq("userId", userId).eq("date_key", dateKey),
      )
      .collect();

    const withItems = [];
    for (const meal of meals) {
      const items = await ctx.db
        .query("meal_items")
        .withIndex("by_meal", (q) => q.eq("meal_id", meal._id))
        .collect();
      withItems.push({
        _id: meal._id,
        slot: meal.slot,
        source: meal.source,
        title: meal.title ?? "Meal",
        eaten_at: meal.eaten_at,
        calories: meal.calories,
        protein_g: meal.protein_g,
        carbs_g: meal.carbs_g,
        fat_g: meal.fat_g,
        fiber_g: meal.fiber_g,
        item_count: meal.item_count,
        image_retained: meal.image_retained === true,
        items: items
          .sort((a, b) => a.position - b.position)
          .map((item) => ({
            _id: item._id,
            name: item.name,
            local_name: item.local_name ?? null,
            portion_value: item.portion_value,
            portion_unit: item.portion_unit,
            grams: item.grams,
            calories: item.calories,
            protein_g: item.protein_g,
            carbs_g: item.carbs_g,
            fat_g: item.fat_g,
            fiber_g: item.fiber_g,
            confidence: item.confidence,
            flagged: item.flagged,
          })),
      });
    }

    withItems.sort((a, b) => a.eaten_at - b.eaten_at);

    // Meals already carry server-derived totals, so the day total is a sum of
    // those rather than a second pass over every item.
    const totals: ScanMacros = {
      calories: Math.round(withItems.reduce((sum, meal) => sum + meal.calories, 0)),
      protein_g: Math.round(
        withItems.reduce((sum, meal) => sum + meal.protein_g, 0),
      ),
      carbs_g: Math.round(withItems.reduce((sum, meal) => sum + meal.carbs_g, 0)),
      fat_g: Math.round(withItems.reduce((sum, meal) => sum + meal.fat_g, 0)),
      fiber_g: Math.round(withItems.reduce((sum, meal) => sum + meal.fiber_g, 0)),
    };

    return {
      date_key: dateKey,
      meals: withItems,
      totals,
    };
  },
});

/** Saves a scanned or edited meal. Idempotent on client_id. */
export const save = mutation({
  args: {
    client_id: v.string(),
    slot: mealSlotValidator,
    source: mealSourceValidator,
    title: v.optional(v.string()),
    notes: v.optional(v.string()),
    image_id: v.optional(v.id("_storage")),
    needs_review: v.optional(v.boolean()),
    items: v.array(itemInputValidator),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);

    const items = args.items
      .map((item) => sanitizeItem(item))
      .filter((item) => item.name.length >= 2)
      .slice(0, SCAN_LIMITS.maxItems);

    if (items.length === 0) {
      throw new ConvexError({
        code: "EMPTY_MEAL",
        message: "Add at least one dish before saving.",
      });
    }

    const clientId = sanitizeText(args.client_id, 64);
    if (clientId.length < 6) {
      throw new ConvexError({
        code: "BAD_CLIENT_ID",
        message: "This meal could not be saved. Please try again.",
      });
    }

    const existing = await ctx.db
      .query("meals")
      .withIndex("by_user_client", (q) =>
        q.eq("userId", userId).eq("client_id", clientId),
      )
      .first();
    if (existing) {
      return { meal_id: existing._id, date_key: existing.date_key };
    }

    const now = Date.now();
    const totals = sumMacros(items);
    const dateKey = istDateKey(now);
    const title = sanitizeText(args.title, 80) || mealTitle(items);

    const mealId = await ctx.db.insert("meals", {
      userId,
      client_id: clientId,
      date_key: dateKey,
      eaten_at: now,
      slot: args.slot,
      source: args.source,
      title,
      notes: sanitizeText(args.notes, 240) || undefined,
      image_id: args.image_id,
      image_retained: args.image_id !== undefined,
      needs_review: args.needs_review === true,
      calories: totals.calories,
      protein_g: totals.protein_g,
      carbs_g: totals.carbs_g,
      fat_g: totals.fat_g,
      fiber_g: totals.fiber_g,
      item_count: items.length,
      created_at: now,
      updated_at: now,
    });

    for (const [index, item] of items.entries()) {
      await ctx.db.insert("meal_items", {
        userId,
        meal_id: mealId,
        name: item.name,
        local_name: item.local_name ?? undefined,
        portion_value: item.portion_value,
        portion_unit: item.portion_unit,
        grams: item.grams,
        calories: item.calories,
        protein_g: item.protein_g,
        carbs_g: item.carbs_g,
        fat_g: item.fat_g,
        fiber_g: item.fiber_g,
        confidence: item.confidence,
        flagged: item.flagged,
        position: index,
      });
    }

    return { meal_id: mealId, date_key: dateKey };
  },
});

/** Deletes a meal and its items, only if the caller owns it. */
export const remove = mutation({
  args: { meal_id: v.id("meals") },
  handler: async (ctx, { meal_id }) => {
    const userId = await requireUserId(ctx);
    const meal = await ctx.db.get(meal_id);
    if (!meal || meal.userId !== userId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "You do not have access to that meal.",
      });
    }

    const items = await ctx.db
      .query("meal_items")
      .withIndex("by_meal", (q) => q.eq("meal_id", meal_id))
      .collect();
    for (const item of items) {
      await ctx.db.delete(item._id);
    }
    await ctx.db.delete(meal_id);
    return { ok: true as const };
  },
});
