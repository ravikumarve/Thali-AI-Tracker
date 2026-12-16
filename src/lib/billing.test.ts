import { describe, expect, it } from "bun:test";

import {
  PRO_PLANS,
  constantTimeEqual,
  formatInr,
  inferBillingPeriod,
  parseRevenueCatSubscriber,
  parseRevenueCatWebhook,
  subscriptionSummary,
  summarizeFunnelCounts,
} from "./billing";

const NOW = Date.UTC(2026, 11, 16, 8, 0, 0);
const FUTURE = NOW + 10 * 24 * 60 * 60 * 1000;
const PAST = NOW - 60 * 1000;

describe("PRO_PLANS & INR formatting", () => {
  it("matches landing pricing in INR", () => {
    expect(PRO_PLANS.monthly.price_inr).toBe(199);
    expect(PRO_PLANS.annual.price_inr).toBe(1499);
    expect(formatInr(1499)).toBe("₹1,499");
    expect(inferBillingPeriod("thali_pro_annual_p1y")).toBe("annual");
    expect(inferBillingPeriod("thali_pro_monthly")).toBe("monthly");
  });
});

describe("parseRevenueCatWebhook", () => {
  it("activates trial on INITIAL_PURCHASE for pro entitlement", () => {
    const parsed = parseRevenueCatWebhook(
      {
        event: {
          type: "INITIAL_PURCHASE",
          app_user_id: "user_123",
          entitlement_ids: ["pro"],
          product_id: "thali_pro_annual",
          period_type: "TRIAL",
          expiration_at_ms: FUTURE,
        },
      },
      NOW,
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.is_active).toBe(true);
    expect(parsed?.is_trial).toBe(true);
    expect(parsed?.period_type).toBe("annual");
    expect(parsed?.will_renew).toBe(true);
  });

  it("keeps Pro active until expiration on CANCELLATION", () => {
    const parsed = parseRevenueCatWebhook(
      {
        event: {
          type: "CANCELLATION",
          app_user_id: "user_123",
          entitlement_ids: ["pro"],
          product_id: "thali_pro_monthly",
          expiration_at_ms: FUTURE,
        },
      },
      NOW,
    );
    expect(parsed?.is_active).toBe(true);
    expect(parsed?.will_renew).toBe(false);
  });

  it("revokes Pro on EXPIRATION", () => {
    const parsed = parseRevenueCatWebhook(
      {
        event: {
          type: "EXPIRATION",
          app_user_id: "user_123",
          entitlement_ids: ["pro"],
          product_id: "thali_pro_monthly",
          expiration_at_ms: PAST,
        },
      },
      NOW,
    );
    expect(parsed?.is_active).toBe(false);
    expect(parsed?.will_renew).toBe(false);
  });
});

describe("parseRevenueCatSubscriber", () => {
  it("extracts active entitlement from REST v1 subscriber payload", () => {
    const parsed = parseRevenueCatSubscriber(
      {
        subscriber: {
          entitlements: {
            pro: {
              expires_date: new Date(FUTURE).toISOString(),
              product_identifier: "thali_pro_annual",
            },
          },
          subscriptions: {
            thali_pro_annual: {
              period_type: "normal",
              unsubscribe_detected_at: null,
            },
          },
        },
      },
      "user_123",
      NOW,
    );
    expect(parsed?.is_active).toBe(true);
    expect(parsed?.period_type).toBe("annual");
    expect(parsed?.will_renew).toBe(true);
  });
});

describe("constantTimeEqual & summaries", () => {
  it("compares webhook secrets safely", () => {
    expect(constantTimeEqual("Bearer abc", "Bearer abc")).toBe(true);
    expect(constantTimeEqual("Bearer abc", "Bearer abd")).toBe(false);
    expect(constantTimeEqual("short", "longer-secret")).toBe(false);
  });

  it("formats funnel metrics and subscription summaries", () => {
    const funnel = summarizeFunnelCounts([
      { event: "scan_limit_hit" },
      { event: "paywall_viewed" },
      { event: "paywall_viewed" },
      { event: "trial_started" },
    ]);
    expect(funnel.conversion_pct).toBe(50);

    const summary = subscriptionSummary(
      {
        is_pro: true,
        entitlement: "pro",
        period_type: "annual",
        expires_at: FUTURE,
        is_trial: true,
        will_renew: true,
      },
      NOW,
    );
    expect(summary.badge).toBe("Trial");
    expect(summary.isActive).toBe(true);
  });
});
