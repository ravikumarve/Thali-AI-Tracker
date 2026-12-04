import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { istDateKey } from "../lib/quota";
import { sanitizeText, sumMacros, type ScanMacros } from "../lib/scan";
import { getOptionalUserId, requireUserId } from "./lib/access";
import { mealSlotValidator, portionUnitValidator } from "./schema";

/**
 * Saved multi-item meals ("my usual thali").
 *
 * A favourite is a snapshot: the numbers stay as they were when it was saved,
 * so logging it again is instant and never depends on the catalogue still
 * holding today's recipe. Every read/write is scoped to the session user.
 */

const favoriteItemValidator = v.object({
  food_reference_id: v.optional(v.id("food_reference")),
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
});

const MAX_FAVORITES = 60;
const MAX_FAVORITE_ITEMS = 20;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return [];

    const rows = await ctx.db
      .query("favorites")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(MAX_FAVORITES);

    return rows.sort(
      (a, b) => b.last_used_at - a.last_used_at || b.created_at - a.created_at,
    );
  },
});

export const save = mutation({
  args: {
    label: v.string(),
    items: v.array(favoriteItemValidator),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);

    const label = sanitizeText(args.label, 60);
    if (label.length < 2) {
      throw new ConvexError({
        code: "BAD_LABEL",
        message: "Give this thali a name first.",
      });
    }

    const items = args.items
      .map((item) => ({
        food_reference_id: item.food_reference_id,
        name: sanitizeText(item.name, 64),
        local_name: sanitizeText(item.local_name, 64) || undefined,
        portion_value: round1(clamp(item.portion_value, 0.25, 40)),
        portion_unit: item.portion_unit,
        grams: round1(clamp(item.grams, 1, 2000)),
        calories: Math.round(clamp(item.calories, 5, 2500)),
        protein_g: round1(clamp(item.protein_g, 0, 500)),
        carbs_g: round1(clamp(item.carbs_g, 0, 500)),
        fat_g: round1(clamp(item.fat_g, 0, 500)),
        fiber_g: round1(clamp(item.fiber_g, 0, 150)),
      }))
      .filter((item) => item.name.length >= 2)
      .slice(0, MAX_FAVORITE_ITEMS);

    if (items.length === 0) {
      throw new ConvexError({
        code: "EMPTY_FAVORITE",
        message: "Add at least one dish before saving this thali.",
      });
    }

    const totals: ScanMacros = sumMacros(
      items.map((item) => ({
        ...item,
        name: item.name,
        local_name: item.local_name ?? null,
        confidence: 1,
        flagged: false,
        reference_note: null,
      })),
    );

    const now = Date.now();
    const existing = await ctx.db
      .query("favorites")
      .withIndex("by_user_label", (q) =>
        q.eq("userId", userId).eq("label", label),
      )
      .first();

    if (existing) {
      // Saving under the same name replaces the snapshot rather than piling
      // up near-duplicates in the list.
      await ctx.db.patch(existing._id, {
        items,
        calories: totals.calories,
        protein_g: totals.protein_g,
        carbs_g: totals.carbs_g,
        fat_g: totals.fat_g,
        fiber_g: totals.fiber_g,
      });
      return { favorite_id: existing._id, replaced: true };
    }

    const count = (
      await ctx.db
        .query("favorites")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .take(MAX_FAVORITES)
    ).length;
    if (count >= MAX_FAVORITES) {
      throw new ConvexError({
        code: "TOO_MANY_FAVORITES",
        message: "You have saved the maximum number of thalis. Remove one first.",
      });
    }

    const favoriteId = await ctx.db.insert("favorites", {
      userId,
      label,
      items,
      calories: totals.calories,
      protein_g: totals.protein_g,
      carbs_g: totals.carbs_g,
      fat_g: totals.fat_g,
      fiber_g: totals.fiber_g,
      use_count: 0,
      last_used_at: 0,
      created_at: now,
    });

    return { favorite_id: favoriteId, replaced: false };
  },
});

export const remove = mutation({
  args: { favorite_id: v.id("favorites") },
  handler: async (ctx, { favorite_id }) => {
    const userId = await requireUserId(ctx);
    const favorite = await ctx.db.get(favorite_id);
    if (!favorite || favorite.userId !== userId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "You do not have access to that saved thali.",
      });
    }
    await ctx.db.delete(favorite_id);
    return { ok: true as const };
  },
});

/**
 * Logs a saved thali into today's diary and bumps its use count. The meal
 * totals are re-derived from the stored items, never trusted from the client.
 */
export const log = mutation({
  args: {
    favorite_id: v.id("favorites"),
    client_id: v.string(),
    slot: mealSlotValidator,
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const favorite = await ctx.db.get(args.favorite_id);
    if (!favorite || favorite.userId !== userId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "You do not have access to that saved thali.",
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

    const items = favorite.items.map((item) => ({
      ...item,
      name: sanitizeText(item.name, 64),
      local_name: sanitizeText(item.local_name, 64) || null,
      confidence: 1,
      flagged: false,
      reference_note: null,
    }));

    if (items.length === 0) {
      throw new ConvexError({
        code: "EMPTY_FAVORITE",
        message: "That saved thali has no dishes left.",
      });
    }

    const now = Date.now();
    const totals = sumMacros(items);
    const dateKey = istDateKey(now);

    const mealId = await ctx.db.insert("meals", {
      userId,
      client_id: clientId,
      date_key: dateKey,
      eaten_at: now,
      slot: args.slot,
      source: "favorite",
      title: favorite.label,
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
        food_reference_id: item.food_reference_id,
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
        confidence: 1,
        flagged: false,
        position: index,
      });
    }

    await ctx.db.patch(favorite._id, {
      use_count: favorite.use_count + 1,
      last_used_at: now,
    });

    return { meal_id: mealId, date_key: dateKey };
  },
});
