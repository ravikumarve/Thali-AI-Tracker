import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { Infer, v } from "convex/values";

/* ------------------------------------------------------------------ *
 * Thali AI — data model
 *
 * Postgres/Supabase RLS is replaced by Convex's function-level access
 * control: every user-owned table carries `userId`, and every public
 * query/mutation resolves the caller with getAuthUserId() and scopes
 * all reads/writes to that id (see src/convex/lib/access.ts).
 * food_reference is global reference data: readable by any signed-in
 * user, written only by trusted server code (seeds/admin).
 * ------------------------------------------------------------------ */

// default user roles. can add / remove based on the project as needed
export const ROLES = {
  ADMIN: "admin",
  USER: "user",
  MEMBER: "member",
} as const;

export const roleValidator = v.union(
  v.literal(ROLES.ADMIN),
  v.literal(ROLES.USER),
  v.literal(ROLES.MEMBER),
);
export type Role = Infer<typeof roleValidator>;

// --- domain validators (shared with frontend types) -----------------

export const goalValidator = v.union(
  v.literal("lose"),
  v.literal("maintain"),
  v.literal("gain"),
);

export const sexValidator = v.union(
  v.literal("female"),
  v.literal("male"),
  v.literal("other"),
);

export const activityValidator = v.union(
  v.literal("sedentary"),
  v.literal("light"),
  v.literal("moderate"),
  v.literal("active"),
  v.literal("very_active"),
);

export const dietTypeValidator = v.union(
  v.literal("vegetarian"),
  v.literal("non_vegetarian"),
  v.literal("eggetarian"),
  v.literal("vegan"),
  v.literal("jain"),
);

/** Food's own diet class — used to keep non-veg out of veg plans. */
export const dishClassValidator = v.union(
  v.literal("vegan"),
  v.literal("vegetarian"),
  v.literal("eggetarian"),
  v.literal("non_vegetarian"),
);

/** Indian portion units, used across scans, manual logging and recipes. */
export const portionUnitValidator = v.union(
  v.literal("katori"),
  v.literal("roti"),
  v.literal("ladle"),
  v.literal("plate"),
  v.literal("glass"),
  v.literal("piece"),
  v.literal("bowl"),
  v.literal("cup"),
  v.literal("tbsp"),
  v.literal("tsp"),
  v.literal("gram"),
  v.literal("ml"),
  v.literal("serving"),
);

export const mealSlotValidator = v.union(
  v.literal("breakfast"),
  v.literal("lunch"),
  v.literal("snack"),
  v.literal("dinner"),
);

export const mealSourceValidator = v.union(
  v.literal("scan"),
  v.literal("text"),
  v.literal("voice"),
  v.literal("manual"),
  v.literal("favorite"),
);

export const languageValidator = v.union(v.literal("en"), v.literal("hi"));
export const unitSystemValidator = v.union(
  v.literal("metric"),
  v.literal("imperial"),
);

/** Weekly pace the user chose during onboarding. */
export const paceValidator = v.union(
  v.literal("gentle"),
  v.literal("steady"),
);

export const reminderFrequencyValidator = v.union(
  v.literal("daily"),
  v.literal("weekly"),
);

// --- reusable object shapes -----------------------------------------

export const macrosValidator = v.object({
  calories: v.number(),
  protein_g: v.number(),
  carbs_g: v.number(),
  fat_g: v.number(),
  fiber_g: v.number(),
});

export const per100gValidator = macrosValidator;

export const defaultPortionValidator = v.object({
  value: v.number(),
  unit: portionUnitValidator,
  grams: v.number(),
});

export const favoriteItemValidator = v.object({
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

const schema = defineSchema(
  {
    // default auth tables using convex auth.
    ...authTables, // do not remove or modify

    // the users table is the default users table that is brought in by the authTables
    users: defineTable({
      name: v.optional(v.string()), // name of the user. do not remove
      image: v.optional(v.string()), // image of the user. do not remove
      email: v.optional(v.string()), // email of the user. do not remove
      emailVerificationTime: v.optional(v.number()), // email verification time. do not remove
      isAnonymous: v.optional(v.boolean()), // is the user anonymous. do not remove

      role: v.optional(roleValidator), // role of the user. do not remove
    }).index("email", ["email"]), // index for the email. do not remove or modify

    /** One profile per auth user. Created on first authenticated load. */
    profiles: defineTable({
      userId: v.id("users"),
      name: v.optional(v.string()),
      email: v.optional(v.string()),
      sex: v.optional(sexValidator),
      age: v.optional(v.number()),
      height_cm: v.optional(v.number()),
      weight_kg: v.optional(v.number()),
      target_weight_kg: v.optional(v.number()),
      activity_level: v.optional(activityValidator),
      diet_type: v.optional(dietTypeValidator),
      goal: v.optional(goalValidator),
      pace: v.optional(paceValidator),
      language: v.optional(languageValidator),
      unit_system: v.optional(unitSystemValidator),
      timezone: v.optional(v.string()),
      onboarded_at: v.optional(v.number()),
      /** Last step the wizard saved, so onboarding can resume. */
      onboarding_step: v.optional(v.number()),
      consent_version: v.optional(v.string()),
      consent_at: v.optional(v.number()),
      /** DPDP: only keep meal photos when the user explicitly opts in. */
      store_meal_images: v.optional(v.boolean()),
      /** Opt-in weigh-in & meal logging reminders. */
      reminder_enabled: v.optional(v.boolean()),
      reminder_frequency: v.optional(reminderFrequencyValidator),
      reminder_hour: v.optional(v.number()),
      createdAt: v.number(),
      updatedAt: v.number(),
    }).index("by_userId", ["userId"]),

    /** Immutable snapshots of the computed plan, newest active wins. */
    goals: defineTable({
      userId: v.id("users"),
      goal: goalValidator,
      daily_calories: v.number(),
      protein_g: v.number(),
      carbs_g: v.number(),
      fat_g: v.number(),
      fiber_g: v.number(),
      target_weight_kg: v.optional(v.number()),
      maintenance_calories: v.optional(v.number()),
      bmr: v.optional(v.number()),
      weekly_rate_kg: v.optional(v.number()),
      /** Signed kcal/day: negative for a deficit, positive for a surplus. */
      daily_adjustment: v.optional(v.number()),
      protein_per_kg: v.optional(v.number()),
      formula: v.optional(v.string()),
      is_active: v.boolean(),
      created_at: v.number(),
    })
      .index("by_userId", ["userId"])
      .index("by_user_active", ["userId", "is_active"]),

    /** Logged meals; totals denormalised for fast daily summaries. */
    meals: defineTable({
      userId: v.id("users"),
      /** Client-generated id, enables offline queue idempotency. */
      client_id: v.string(),
      date_key: v.string(), // YYYY-MM-DD in the user's timezone
      eaten_at: v.number(),
      slot: mealSlotValidator,
      source: mealSourceValidator,
      title: v.optional(v.string()),
      notes: v.optional(v.string()),
      image_id: v.optional(v.id("_storage")),
      image_retained: v.optional(v.boolean()),
      needs_review: v.optional(v.boolean()),
      calories: v.number(),
      protein_g: v.number(),
      carbs_g: v.number(),
      fat_g: v.number(),
      fiber_g: v.number(),
      item_count: v.number(),
      created_at: v.number(),
      updated_at: v.number(),
    })
      .index("by_user_date", ["userId", "date_key"])
      .index("by_user_client", ["userId", "client_id"])
      .index("by_user_eaten", ["userId", "eaten_at"]),

    /** Individual dishes inside a meal (a thali is many items). */
    meal_items: defineTable({
      userId: v.id("users"),
      meal_id: v.id("meals"),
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
      confidence: v.number(), // 0..1
      /** True when the AI estimate deviates >35% from the reference range. */
      flagged: v.boolean(),
      position: v.number(),
    })
      .index("by_meal", ["meal_id"])
      .index("by_user", ["userId"]),

    /** Global Indian food database with per-100g reference values. */
    food_reference: defineTable({
      slug: v.string(),
      name: v.string(),
      local_name: v.optional(v.string()),
      aliases: v.array(v.string()), // Hinglish + regional names
      dish_class: dishClassValidator,
      jain_friendly: v.boolean(),
      category: v.string(), // dal | sabzi | bread | rice | breakfast | ...
      per_100g: per100gValidator,
      default_portion: defaultPortionValidator,
      /** Plausible kcal band for this dish, used for AI cross-checks. */
      kcal_range: v.optional(
        v.object({ min: v.number(), max: v.number() }),
      ),
      /** Optional code from a licensed reference dataset, once imported. */
      reference_code: v.optional(v.string()),
      source: v.string(),
    })
      .index("by_slug", ["slug"])
      .index("by_category", ["category"])
      .index("by_dish_class", ["dish_class"])
      .searchIndex("search_name", {
        searchField: "name",
        filterFields: ["category", "dish_class"],
      }),

    /** Saved multi-item meals ("my usual thali"). */
    favorites: defineTable({
      userId: v.id("users"),
      label: v.string(),
      items: v.array(favoriteItemValidator),
      calories: v.number(),
      protein_g: v.number(),
      carbs_g: v.number(),
      fat_g: v.number(),
      fiber_g: v.number(),
      use_count: v.number(),
      last_used_at: v.number(),
      created_at: v.number(),
    })
      .index("by_user", ["userId"])
      .index("by_user_label", ["userId", "label"]),

    weight_logs: defineTable({
      userId: v.id("users"),
      date_key: v.string(),
      weight_kg: v.number(),
      note: v.optional(v.string()),
      logged_at: v.number(),
    })
      .index("by_user_date", ["userId", "date_key"])
      .index("by_user_logged", ["userId", "logged_at"]),

    /** One row per AI scan — drives free limits, rate limits and cost logs. */
    scans_usage: defineTable({
      userId: v.id("users"),
      date_key: v.string(),
      status: v.union(
        v.literal("success"),
        v.literal("failed"),
        v.literal("rejected"),
      ),
      image_hash: v.optional(v.string()),
      model: v.optional(v.string()),
      /** True when the fallback model served this scan. */
      used_fallback: v.optional(v.boolean()),
      prompt_tokens: v.optional(v.number()),
      output_tokens: v.optional(v.number()),
      cost_usd: v.optional(v.number()),
      latency_ms: v.optional(v.number()),
      created_at: v.number(),
    })
      .index("by_user_date", ["userId", "date_key"])
      .index("by_user_created", ["userId", "created_at"])
      .index("by_image_hash", ["image_hash"])
      // Deployment-wide daily count for the global AI budget and admin view.
      .index("by_date", ["date_key"])
      .index("by_created", ["created_at"]),

    /** Cached parse result keyed by image hash + diet/context. */
    scan_cache: defineTable({
      image_hash: v.string(),
      cache_key: v.string(), // `${image_hash}:${diet}:${context}`
      result_json: v.string(),
      created_at: v.number(),
    })
      .index("by_cache_key", ["cache_key"])
      .index("by_image_hash", ["image_hash"]),

    /** Mirror of RevenueCat entitlements for server-side gating. */
    subscriptions_cache: defineTable({
      userId: v.id("users"),
      entitlement: v.string(), // e.g. "pro"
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
      updated_at: v.number(),
    }).index("by_user", ["userId"]),

    /** Lightweight conversion & paywall funnel telemetry (no PII or food photos). */
    analytics_events: defineTable({
      userId: v.optional(v.id("users")),
      event: v.string(),
      source: v.optional(v.string()),
      plan_id: v.optional(v.string()),
      meta_json: v.optional(v.string()),
      created_at: v.number(),
    })
      .index("by_created", ["created_at"])
      .index("by_event_created", ["event", "created_at"])
      .index("by_user", ["userId"]),
  },
  {
    schemaValidation: false,
  },
);

export default schema;
