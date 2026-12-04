import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Access control layer — the Convex equivalent of Postgres RLS.
 *
 * Rules for every function in this project:
 *  1. Never accept `userId` as an argument. Resolve it from the session.
 *  2. Every query filters user-owned tables by `userId`.
 *  3. Every mutation loads the target doc and asserts ownership before
 *     patching or deleting, so a forged document id can't reach another
 *     user's rows.
 *  4. Global reference data (food_reference) is read-only for clients.
 */

export type AuthedCtx = QueryCtx | MutationCtx;

export async function getOptionalUserId(
  ctx: AuthedCtx,
): Promise<Id<"users"> | null> {
  return await getAuthUserId(ctx);
}

export async function requireUserId(ctx: AuthedCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) {
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "Please sign in to continue.",
    });
  }
  return userId;
}

/** Assert that a user-owned document belongs to the caller. */
export function assertOwnedBy(doc: { userId: Id<"users"> } | null, userId: Id<"users">) {
  if (!doc || doc.userId !== userId) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "You do not have access to this record.",
    });
  }
}

/** Load a doc by id and assert the caller owns it. */
export async function getOwnedDoc<TableName extends "meals" | "meal_items" | "favorites" | "weight_logs" | "goals">(
  ctx: AuthedCtx,
  table: TableName,
  id: Id<TableName>,
): Promise<Doc<TableName>> {
  const doc = (await ctx.db.get(id)) as Doc<TableName> | null;
  assertOwnedBy(doc as { userId: Id<"users"> } | null, await requireUserId(ctx));
  return doc as Doc<TableName>;
}

/** True when the user has an active Pro entitlement (checked server-side). */
export async function hasActivePro(ctx: AuthedCtx, userId: Id<"users">) {
  const subs = await ctx.db
    .query("subscriptions_cache")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  const now = Date.now();
  return subs.some(
    (sub) =>
      sub.is_active &&
      sub.entitlement === "pro" &&
      (sub.expires_at === undefined || sub.expires_at > now),
  );
}
