import { internalMutation, query } from "./_generated/server";
import { getOptionalUserId } from "./lib/access";
import { FOOD_SEED } from "../lib/food-seed";

/**
 * Global Indian food catalogue.
 *
 * Reads require a session (the catalogue is product data, not a public API).
 * Writes happen only through `seed`, an internal mutation run from the CLI:
 * no client can alter reference values, which keeps the AI cross-checks
 * trustworthy.
 */

const CATALOGUE_LIMIT = 400;

export const catalogue = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return [];

    const rows = await ctx.db
      .query("food_reference")
      .take(CATALOGUE_LIMIT);

    return rows
      .map((row) => ({
        slug: row.slug,
        name: row.name,
        local_name: row.local_name ?? null,
        aliases: row.aliases,
        category: row.category,
        dish_class: row.dish_class,
        jain_friendly: row.jain_friendly,
        per_100g: row.per_100g,
        default_portion: row.default_portion,
        kcal_range: row.kcal_range ?? null,
        source: row.source,
      }))
      .sort(
        (a, b) =>
          a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
      );
  },
});

/** Row count for the /log header and the README's verification step. */
export const count = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return 0;
    const rows = await ctx.db.query("food_reference").take(1000);
    return rows.length;
  },
});

/**
 * Idempotent import of the hand-written reference catalogue. Matches on slug,
 * so re-running it after a data edit updates rows instead of duplicating them.
 *
 *   bunx convex run foods:seed
 */
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    let inserted = 0;
    let updated = 0;

    for (const row of FOOD_SEED) {
      const existing = await ctx.db
        .query("food_reference")
        .withIndex("by_slug", (q) => q.eq("slug", row.slug))
        .first();

      const doc = {
        slug: row.slug,
        name: row.name,
        local_name: row.local_name ?? undefined,
        aliases: row.aliases,
        dish_class: row.dish_class,
        jain_friendly: row.jain_friendly,
        category: row.category,
        per_100g: row.per_100g,
        default_portion: row.default_portion,
        kcal_range: row.kcal_range,
        reference_code: row.reference_code,
        source: row.source,
      };

      if (existing) {
        await ctx.db.patch(existing._id, doc);
        updated += 1;
      } else {
        await ctx.db.insert("food_reference", doc);
        inserted += 1;
      }
    }

    return { inserted, updated, total: FOOD_SEED.length };
  },
});
