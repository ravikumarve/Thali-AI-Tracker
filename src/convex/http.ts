import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { auth } from "./auth";
import {
  constantTimeEqual,
  parseRevenueCatWebhook,
} from "../lib/billing";

const http = httpRouter();

auth.addHttpRoutes(http);

/**
 * RevenueCat Webhook receiver (`POST /webhooks/revenuecat`).
 * Verifies Authorization header against REVENUECAT_WEBHOOK_SECRET and mirrors
 * entitlement state into `subscriptions_cache`.
 */
http.route({
  path: "/webhooks/revenuecat",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = (process.env.REVENUECAT_WEBHOOK_SECRET ?? "").trim();
    if (!secret) {
      return new Response("Webhook secret not configured", { status: 503 });
    }

    const authHeader = (request.headers.get("authorization") ?? "").trim();
    const isAuthorized =
      authHeader.length > 0 &&
      (constantTimeEqual(authHeader, secret) ||
        constantTimeEqual(authHeader, `Bearer ${secret}`));

    if (!isAuthorized) {
      return new Response("Unauthorized", { status: 401 });
    }

    let rawText = "";
    let payload: unknown;
    try {
      rawText = await request.text();
      payload = JSON.parse(rawText);
    } catch {
      return new Response("Invalid JSON payload", { status: 400 });
    }

    const normalized = parseRevenueCatWebhook(payload);
    if (!normalized) {
      return new Response(JSON.stringify({ ok: true, ignored: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    const result = await ctx.runMutation(
      internal.subscriptions.upsertFromRevenueCat,
      {
        appUserId: normalized.appUserId,
        entitlement: normalized.entitlement,
        is_active: normalized.is_active,
        product_id: normalized.product_id,
        period_type: normalized.period_type,
        expires_at: normalized.expires_at,
        is_trial: normalized.is_trial,
        will_renew: normalized.will_renew,
        source: "revenuecat",
        raw_payload: rawText,
      },
    );

    if (result.applied && normalized.event_type === "INITIAL_PURCHASE") {
      await ctx.runMutation(internal.analytics.recordServerEvent, {
        appUserId: normalized.appUserId,
        event: normalized.is_trial ? "trial_started" : "purchase_completed",
        source: "webhook",
        plan_id: normalized.period_type ?? normalized.product_id,
      });
    } else if (result.applied && normalized.event_type === "TRIAL_CONVERTED") {
      await ctx.runMutation(internal.analytics.recordServerEvent, {
        appUserId: normalized.appUserId,
        event: "purchase_completed",
        source: "webhook",
        plan_id: normalized.period_type ?? normalized.product_id,
      });
    }

    return new Response(
      JSON.stringify({ ok: true, applied: result.applied }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
  }),
});

export default http;
