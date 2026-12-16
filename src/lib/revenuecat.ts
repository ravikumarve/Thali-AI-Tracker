/**
 * Capacitor RevenueCat wrapper for Thali Pro on Android (Google Play Billing).
 * Safely degrades to `"web"` on browsers or `"unconfigured"` when
 * `VITE_REVENUECAT_ANDROID_KEY` is omitted so preview builds never crash.
 */

import { Capacitor } from "@capacitor/core";
import {
  PACKAGE_TYPE,
  Purchases,
  type PurchasesOffering,
  type PurchasesPackage,
} from "@revenuecat/purchases-capacitor";
import { PRO_ENTITLEMENT_ID, type BillingPeriod } from "./billing";

export type BillingAvailability = "ready" | "web" | "unconfigured";

let configuredForKey: string | null = null;
let lastLoggedInUserId: string | null = null;

export function getRevenueCatApiKey(): string {
  return (import.meta.env.VITE_REVENUECAT_ANDROID_KEY ?? "").trim();
}

export function getBillingAvailability(): BillingAvailability {
  if (!Capacitor.isNativePlatform()) return "web";
  if (!getRevenueCatApiKey()) return "unconfigured";
  return "ready";
}

export async function ensureRevenueCatConfigured(
  appUserId?: string,
): Promise<boolean> {
  if (getBillingAvailability() !== "ready") return false;
  const apiKey = getRevenueCatApiKey();

  if (configuredForKey !== apiKey) {
    await Purchases.configure({
      apiKey,
      appUserID: appUserId || undefined,
    });
    configuredForKey = apiKey;
    lastLoggedInUserId = appUserId ?? null;
    return true;
  }

  if (appUserId && appUserId !== lastLoggedInUserId) {
    await Purchases.logIn({ appUserID: appUserId });
    lastLoggedInUserId = appUserId;
  }
  return true;
}

export interface StorePackageSummary {
  annual: PurchasesPackage | null;
  monthly: PurchasesPackage | null;
}

function resolvePackagesFromOffering(
  offering: PurchasesOffering | null,
): StorePackageSummary {
  if (!offering) return { annual: null, monthly: null };
  const annual =
    offering.annual ??
    offering.availablePackages.find(
      (pkg) => pkg.packageType === PACKAGE_TYPE.ANNUAL,
    ) ??
    null;
  const monthly =
    offering.monthly ??
    offering.availablePackages.find(
      (pkg) => pkg.packageType === PACKAGE_TYPE.MONTHLY,
    ) ??
    null;
  return { annual, monthly };
}

export async function fetchProPackages(
  appUserId?: string,
): Promise<StorePackageSummary> {
  const ok = await ensureRevenueCatConfigured(appUserId);
  if (!ok) return { annual: null, monthly: null };
  const offerings = await Purchases.getOfferings();
  return resolvePackagesFromOffering(offerings.current);
}

export type PurchaseAttemptOutcome =
  | { status: "purchased"; isProActive: boolean; productId: string }
  | { status: "cancelled" }
  | { status: "unavailable"; reason: "web" | "unconfigured" | "no_offering" };

function isUserCancelledError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { userCancelled?: unknown; code?: unknown };
  if (record.userCancelled === true) return true;
  return record.code === 1 || record.code === "1" || record.code === "PURCHASE_CANCELLED_ERROR";
}

export async function purchaseProPlan(
  planId: BillingPeriod,
  appUserId?: string,
): Promise<PurchaseAttemptOutcome> {
  const availability = getBillingAvailability();
  if (availability !== "ready") {
    return { status: "unavailable", reason: availability };
  }

  const packages = await fetchProPackages(appUserId);
  const selected = planId === "annual" ? packages.annual : packages.monthly;
  if (!selected) {
    return { status: "unavailable", reason: "no_offering" };
  }

  try {
    const result = await Purchases.purchasePackage({ aPackage: selected });
    const isProActive = Boolean(
      result.customerInfo.entitlements.active[PRO_ENTITLEMENT_ID],
    );
    return {
      status: "purchased",
      isProActive,
      productId: result.productIdentifier,
    };
  } catch (error) {
    if (isUserCancelledError(error)) {
      return { status: "cancelled" };
    }
    throw error;
  }
}

export async function restoreProPurchases(
  appUserId?: string,
): Promise<{
  availability: BillingAvailability;
  isProActive: boolean;
}> {
  const availability = getBillingAvailability();
  if (availability !== "ready") {
    return { availability, isProActive: false };
  }
  await ensureRevenueCatConfigured(appUserId);
  const { customerInfo } = await Purchases.restorePurchases();
  const isProActive = Boolean(
    customerInfo.entitlements.active[PRO_ENTITLEMENT_ID],
  );
  return { availability, isProActive };
}
