/**
 * Shared Thali Pro plans, INR pricing, RevenueCat payload normalisation, and
 * conversion-funnel analytics helpers. Pure TypeScript so Convex functions,
 * React components, and unit tests stay on one source of truth.
 */

export const PRO_ENTITLEMENT_ID = "pro";
export const PRO_TRIAL_DAYS = 3;

export type BillingPeriod = "monthly" | "annual";

export interface ProPlanSpec {
  id: BillingPeriod;
  product_id: string;
  label: string;
  price_inr: number;
  price_label: string;
  period_suffix: string;
  monthly_equiv_inr: number;
  savings_pct: number | null;
  badge: string | null;
  headline_hint: string;
  trial_copy: string;
}

export const PRO_PLANS: Record<BillingPeriod, ProPlanSpec> = {
  annual: {
    id: "annual",
    product_id: "thali_pro_annual",
    label: "Yearly",
    price_inr: 1499,
    price_label: "₹1,499",
    period_suffix: "/year",
    monthly_equiv_inr: 125,
    savings_pct: 37,
    badge: "Save 37%",
    headline_hint: "≈ ₹125/month · billed yearly",
    trial_copy: "3-day free trial, then ₹1,499/year",
  },
  monthly: {
    id: "monthly",
    product_id: "thali_pro_monthly",
    label: "Monthly",
    price_inr: 199,
    price_label: "₹199",
    period_suffix: "/month",
    monthly_equiv_inr: 199,
    savings_pct: null,
    badge: null,
    headline_hint: "Billed monthly · switch to yearly to save",
    trial_copy: "3-day free trial, then ₹199/month",
  },
};

export const ANALYTICS_EVENTS = [
  "scan_limit_hit",
  "paywall_viewed",
  "plan_selected",
  "trial_started",
  "purchase_completed",
  "purchase_restored",
  "purchase_cancelled",
  "purchase_failed",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

const ANALYTICS_EVENT_SET = new Set<string>(ANALYTICS_EVENTS);

export function isAnalyticsEventName(value: string): value is AnalyticsEventName {
  return ANALYTICS_EVENT_SET.has(value);
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function inferBillingPeriod(
  productId?: string | null,
  rawPeriod?: string | null,
): BillingPeriod | undefined {
  const combined = `${productId ?? ""} ${rawPeriod ?? ""}`.toLowerCase();
  if (
    combined.includes("annual") ||
    combined.includes("yearly") ||
    combined.includes("year") ||
    combined.includes("p1y")
  ) {
    return "annual";
  }
  if (
    combined.includes("month") ||
    combined.includes("p1m")
  ) {
    return "monthly";
  }
  return undefined;
}

export interface NormalizedSubscription {
  appUserId: string;
  entitlement: string;
  is_active: boolean;
  product_id?: string;
  period_type?: BillingPeriod;
  expires_at?: number;
  is_trial?: boolean;
  will_renew?: boolean;
  event_type: string;
}

const ACTIVE_WEBHOOK_EVENTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "PRODUCT_CHANGE",
  "UNCANCELLATION",
  "NON_RENEWING_PURCHASE",
  "TRIAL_STARTED",
  "TRIAL_CONVERTED",
]);

const REVOKED_WEBHOOK_EVENTS = new Set([
  "EXPIRATION",
  "REFUND",
  "REVOKE",
]);

/**
 * Parses a RevenueCat webhook JSON body (supports `{ event: { ... } }` or flat
 * payload). Note: CANCELLATION only turns off auto-renewal; access stays active
 * until `expiration_at_ms` passes.
 */
export function parseRevenueCatWebhook(
  body: unknown,
  nowMs = Date.now(),
): NormalizedSubscription | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const event =
    root.event && typeof root.event === "object"
      ? (root.event as Record<string, unknown>)
      : root;

  const eventType =
    typeof event.type === "string" ? event.type.toUpperCase() : "UNKNOWN";
  const appUserId =
    typeof event.app_user_id === "string" ? event.app_user_id.trim() : "";
  if (!appUserId) return null;

  const entitlementIds = Array.isArray(event.entitlement_ids)
    ? event.entitlement_ids.filter((id): id is string => typeof id === "string")
    : typeof event.entitlement_id === "string"
      ? [event.entitlement_id]
      : [];

  // Only sync payloads targeting our Pro entitlement when entitlements are listed.
  if (
    entitlementIds.length > 0 &&
    !entitlementIds.includes(PRO_ENTITLEMENT_ID)
  ) {
    return null;
  }

  const productId =
    typeof event.product_id === "string" ? event.product_id : undefined;
  const expiresAt =
    typeof event.expiration_at_ms === "number" &&
    Number.isFinite(event.expiration_at_ms)
      ? event.expiration_at_ms
      : undefined;
  const periodTypeRaw =
    typeof event.period_type === "string" ? event.period_type : undefined;
  const isTrial = periodTypeRaw?.toUpperCase() === "TRIAL" ? true : undefined;

  let isActive: boolean;
  let willRenew: boolean | undefined;

  if (REVOKED_WEBHOOK_EVENTS.has(eventType)) {
    isActive = false;
    willRenew = false;
  } else if (eventType === "CANCELLATION" || eventType === "TRIAL_CANCELLED") {
    willRenew = false;
    isActive = expiresAt !== undefined ? expiresAt > nowMs : false;
  } else if (eventType === "SUBSCRIPTION_PAUSED" || eventType === "BILLING_ISSUE") {
    willRenew = false;
    isActive = expiresAt !== undefined ? expiresAt > nowMs : false;
  } else if (ACTIVE_WEBHOOK_EVENTS.has(eventType)) {
    willRenew = true;
    isActive = expiresAt === undefined || expiresAt > nowMs;
  } else {
    isActive = expiresAt !== undefined ? expiresAt > nowMs : false;
  }

  return {
    appUserId,
    entitlement: PRO_ENTITLEMENT_ID,
    is_active: isActive,
    product_id: productId,
    period_type: inferBillingPeriod(productId, periodTypeRaw),
    expires_at: expiresAt,
    is_trial: isTrial,
    will_renew: willRenew,
    event_type: eventType,
  };
}

/**
 * Parses RevenueCat REST API v1 `/v1/subscribers/{app_user_id}` JSON into the
 * server entitlement mirror shape.
 */
export function parseRevenueCatSubscriber(
  body: unknown,
  appUserId: string,
  nowMs = Date.now(),
): NormalizedSubscription | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const subscriber =
    root.subscriber && typeof root.subscriber === "object"
      ? (root.subscriber as Record<string, unknown>)
      : null;
  if (!subscriber) return null;

  const entitlements =
    subscriber.entitlements && typeof subscriber.entitlements === "object"
      ? (subscriber.entitlements as Record<string, unknown>)
      : {};
  const proRaw = entitlements[PRO_ENTITLEMENT_ID];

  if (!proRaw || typeof proRaw !== "object") {
    return {
      appUserId,
      entitlement: PRO_ENTITLEMENT_ID,
      is_active: false,
      will_renew: false,
      event_type: "REST_SYNC",
    };
  }

  const pro = proRaw as Record<string, unknown>;
  const productId =
    typeof pro.product_identifier === "string"
      ? pro.product_identifier
      : undefined;
  const expiresDate =
    typeof pro.expires_date === "string" ? Date.parse(pro.expires_date) : NaN;
  const expiresAt = Number.isFinite(expiresDate) ? expiresDate : undefined;
  const isActive = expiresAt === undefined || expiresAt > nowMs;

  const subs =
    subscriber.subscriptions && typeof subscriber.subscriptions === "object"
      ? (subscriber.subscriptions as Record<string, unknown>)
      : {};
  const subRecord =
    productId && subs[productId] && typeof subs[productId] === "object"
      ? (subs[productId] as Record<string, unknown>)
      : undefined;

  const isTrial =
    typeof subRecord?.period_type === "string"
      ? subRecord.period_type.toLowerCase() === "trial"
      : undefined;
  const unsubscribeDetected =
    typeof subRecord?.unsubscribe_detected_at === "string" &&
    subRecord.unsubscribe_detected_at.length > 0;

  return {
    appUserId,
    entitlement: PRO_ENTITLEMENT_ID,
    is_active: isActive,
    product_id: productId,
    period_type: inferBillingPeriod(
      productId,
      typeof subRecord?.period_type === "string" ? subRecord.period_type : null,
    ),
    expires_at: expiresAt,
    is_trial: isTrial,
    will_renew: isActive && !unsubscribeDetected,
    event_type: "REST_SYNC",
  };
}

/** Constant-time string comparison for webhook Authorization checks. */
export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export interface SubscriptionMirrorView {
  is_pro: boolean;
  entitlement: string;
  period_type?: BillingPeriod;
  product_id?: string;
  expires_at?: number;
  is_trial?: boolean;
  will_renew?: boolean;
  source?: "revenuecat" | "manual";
}

export function subscriptionSummary(
  sub: SubscriptionMirrorView | null | undefined,
  nowMs = Date.now(),
): {
  title: string;
  subtitle: string;
  badge: string;
  isActive: boolean;
} {
  if (!sub || !sub.is_pro) {
    return {
      title: "Free plan",
      subtitle: "3 AI photo scans/day · unlimited manual logging",
      badge: "Free",
      isActive: false,
    };
  }

  const planLabel =
    sub.period_type === "annual"
      ? "Annual (₹1,499/yr)"
      : sub.period_type === "monthly"
        ? "Monthly (₹199/mo)"
        : "Thali Pro";

  const expiryText =
    sub.expires_at && sub.expires_at > nowMs
      ? `${sub.will_renew === false ? "Ends" : "Renews"} ${new Date(sub.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
      : "Unlimited AI scans active";

  return {
    title: sub.is_trial ? "Thali Pro · 3-day trial" : `Thali Pro · ${planLabel}`,
    subtitle: expiryText,
    badge: sub.is_trial ? "Trial" : "Pro",
    isActive: true,
  };
}

export interface FunnelCounts {
  scan_limit_hit: number;
  paywall_viewed: number;
  trial_started: number;
  purchase_completed: number;
  purchase_restored: number;
  conversion_pct: number;
}

export function summarizeFunnelCounts(
  events: ReadonlyArray<{ event: string }>,
): FunnelCounts {
  let scan_limit_hit = 0;
  let paywall_viewed = 0;
  let trial_started = 0;
  let purchase_completed = 0;
  let purchase_restored = 0;

  for (const row of events) {
    switch (row.event) {
      case "scan_limit_hit":
        scan_limit_hit += 1;
        break;
      case "paywall_viewed":
        paywall_viewed += 1;
        break;
      case "trial_started":
        trial_started += 1;
        break;
      case "purchase_completed":
        purchase_completed += 1;
        break;
      case "purchase_restored":
        purchase_restored += 1;
        break;
    }
  }

  const conversions = trial_started + purchase_completed;
  const conversion_pct =
    paywall_viewed > 0
      ? Math.round((conversions / paywall_viewed) * 1000) / 10
      : 0;

  return {
    scan_limit_hit,
    paywall_viewed,
    trial_started,
    purchase_completed,
    purchase_restored,
    conversion_pct,
  };
}
