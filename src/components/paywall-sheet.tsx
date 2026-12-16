import { useAction, useMutation, useQuery } from "convex/react";
import { Check, Crown, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PRO_PLANS,
  PRO_TRIAL_DAYS,
  subscriptionSummary,
  type BillingPeriod,
} from "@/lib/billing";
import {
  fetchProPackages,
  getBillingAvailability,
  purchaseProPlan,
  restoreProPurchases,
  type StorePackageSummary,
} from "@/lib/revenuecat";
import { cn } from "@/lib/utils";

export type PaywallTriggerSource = "scan_limit" | "settings";

interface PaywallSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: PaywallTriggerSource;
}

const PRO_BENEFITS = [
  "Unlimited AI plate scans every day",
  "Home-cooked, restaurant & street oil calibration",
  "Manual food logging & Indian database remain free forever",
];

/**
 * Thali Pro paywall dialog with INR pricing (₹199/mo or ₹1,499/yr),
 * 3-day free trial, Play Store RevenueCat purchase/restore & analytics.
 */
export function PaywallSheet({
  open,
  onOpenChange,
  source,
}: PaywallSheetProps) {
  const status = useQuery(api.subscriptions.status);
  const syncFromRevenueCat = useAction(api.subscriptions.syncFromRevenueCat);
  const trackEvent = useMutation(api.analytics.track);

  const [selectedPlan, setSelectedPlan] = useState<BillingPeriod>("annual");
  const [packages, setPackages] = useState<StorePackageSummary>({
    annual: null,
    monthly: null,
  });
  const [busyAction, setBusyAction] = useState<
    "purchase" | "restore" | "sync" | null
  >(null);
  const loggedViewRef = useRef(false);

  const availability = getBillingAvailability();
  const isGuest = status?.is_guest === true;
  const summary = subscriptionSummary(status);

  // Track paywall view once per open transition and fetch store prices on Android.
  useEffect(() => {
    if (!open) {
      loggedViewRef.current = false;
      return;
    }

    if (!loggedViewRef.current) {
      loggedViewRef.current = true;
      void trackEvent({
        event: "paywall_viewed",
        source,
        plan_id: selectedPlan,
      }).catch(() => {});
    }

    if (availability === "ready" && status?.userId) {
      let active = true;
      void fetchProPackages(status.userId)
        .then((result) => {
          if (active) setPackages(result);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [open, source, selectedPlan, availability, status?.userId, trackEvent]);

  const handleSelectPlan = (plan: BillingPeriod) => {
    setSelectedPlan(plan);
    void trackEvent({
      event: "plan_selected",
      source,
      plan_id: plan,
    }).catch(() => {});
  };

  const handlePurchase = async () => {
    if (!status?.userId || isGuest) {
      toast.error("Add an email first in Settings before upgrading.");
      return;
    }

    setBusyAction("purchase");
    try {
      const outcome = await purchaseProPlan(selectedPlan, status.userId);
      if (outcome.status === "cancelled") {
        void trackEvent({
          event: "purchase_cancelled",
          source,
          plan_id: selectedPlan,
        }).catch(() => {});
        return;
      }

      if (outcome.status === "unavailable") {
        toast.info(
          outcome.reason === "no_offering"
            ? "Play Store plans are still syncing. Try again in a moment."
            : "Google Play checkout is available in the Android app.",
        );
        return;
      }

      void trackEvent({
        event: "trial_started",
        source,
        plan_id: selectedPlan,
      }).catch(() => {});

      const sync = await syncFromRevenueCat({});
      if (sync.synced && sync.is_active) {
        toast.success("Welcome to Thali Pro — unlimited AI scans are unlocked.");
        onOpenChange(false);
      } else {
        toast.success(
          "Purchase received — your Pro entitlement will finish syncing shortly.",
        );
      }
    } catch (error) {
      void trackEvent({
        event: "purchase_failed",
        source,
        plan_id: selectedPlan,
      }).catch(() => {});
      toast.error(
        error instanceof Error
          ? error.message
          : "Checkout did not finish. No charge was made.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    if (!status?.userId) return;
    setBusyAction("restore");
    try {
      if (availability === "ready") {
        await restoreProPurchases(status.userId);
      }
      const sync = await syncFromRevenueCat({});
      if (sync.synced && sync.is_active) {
        void trackEvent({
          event: "purchase_restored",
          source,
        }).catch(() => {});
        toast.success("Thali Pro restored on this account.");
        onOpenChange(false);
      } else if (!sync.synced && availability !== "ready") {
        toast.info(
          "Restore purchases runs in the Android app or syncs automatically via Google Play.",
        );
      } else {
        toast.info("No active Thali Pro subscription found on this account.");
      }
    } catch {
      toast.error("Could not restore purchases right now. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleManualSync = async () => {
    setBusyAction("sync");
    try {
      const sync = await syncFromRevenueCat({});
      if (sync.synced) {
        toast.success("Subscription status refreshed.");
      } else {
        toast.info("Subscription status is already up to date.");
      }
    } catch {
      toast.error("Could not refresh subscription status.");
    } finally {
      setBusyAction(null);
    }
  };

  const activePlanSpec = PRO_PLANS[selectedPlan];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="clay-lg max-h-[90vh] overflow-y-auto border-none p-5 sm:max-w-md sm:p-6">
        <DialogHeader className="text-left">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            <Crown className="size-3.5" />
            Thali Pro
          </p>
          <DialogTitle className="font-display text-2xl font-extrabold leading-tight">
            {summary.isActive
              ? summary.title
              : source === "scan_limit"
                ? "Today's 3 free scans are used up"
                : "Unlimited scans, every meal"}
          </DialogTitle>
          <DialogDescription className="text-xs leading-5 text-muted-foreground">
            {summary.isActive
              ? summary.subtitle
              : `Start a ${PRO_TRIAL_DAYS}-day free trial in Google Play. Cancel before day ${PRO_TRIAL_DAYS} and pay ₹0.`}
          </DialogDescription>
        </DialogHeader>

        {summary.isActive ? (
          <div className="mt-2 space-y-4">
            <div className="rounded-2xl bg-clay-mint/50 p-4 text-clay-cocoa dark:text-foreground">
              <p className="font-display text-sm font-extrabold">
                Unlimited daily photo scans active
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                You can manage or cancel renewal anytime inside Google Play →
                Subscriptions.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              disabled={busyAction !== null}
              onClick={() => void handleManualSync()}
            >
              {busyAction === "sync" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Refresh subscription status
            </Button>
          </div>
        ) : (
          <div className="mt-1 space-y-4">
            <ul className="space-y-2 text-xs font-semibold text-foreground">
              {PRO_BENEFITS.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Thali Pro plan">
              {(["annual", "monthly"] as const).map((planId) => {
                const spec = PRO_PLANS[planId];
                const storePkg = packages[planId];
                const displayPrice =
                  storePkg?.product.priceString ?? spec.price_label;
                const isSelected = selectedPlan === planId;
                return (
                  <button
                    key={planId}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectPlan(planId)}
                    className={cn(
                      "clay-press relative rounded-2xl p-3.5 text-left transition",
                      isSelected
                        ? "bg-primary/10 ring-2 ring-primary"
                        : "bg-card shadow-[var(--clay-shadow-sm)]",
                    )}
                  >
                    {spec.badge ? (
                      <span className="clay-pill bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                        {spec.badge}
                      </span>
                    ) : null}
                    <p className="mt-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {spec.label}
                    </p>
                    <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                      {displayPrice}
                      <span className="text-xs font-bold text-muted-foreground">
                        {spec.period_suffix}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
                      {spec.headline_hint}
                    </p>
                  </button>
                );
              })}
            </div>

            {availability === "ready" ? (
              <Button
                type="button"
                className="w-full"
                disabled={busyAction !== null || isGuest}
                onClick={() => void handlePurchase()}
              >
                {busyAction === "purchase" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                Start {PRO_TRIAL_DAYS}-day free trial ·{" "}
                {activePlanSpec.price_label}
                {activePlanSpec.period_suffix}
              </Button>
            ) : (
              <div className="rounded-2xl bg-[var(--clay-inset-bg)] p-3.5 text-xs leading-5 text-muted-foreground">
                {availability === "web"
                  ? "In-app checkout uses Google Play Billing on the Thali AI Android app. Open the Android app to start your 3-day free trial."
                  : "Google Play checkout is waiting on the RevenueCat Android key (VITE_REVENUECAT_ANDROID_KEY) in this build."}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-xs">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground"
                disabled={busyAction !== null || !status?.userId}
                onClick={() => void handleRestore()}
              >
                {busyAction === "restore" ? (
                  <Loader2 className="mr-1 size-3.5 animate-spin" />
                ) : null}
                Restore purchases
              </Button>
              <span className="text-[11px] font-semibold text-muted-foreground">
                {activePlanSpec.trial_copy}
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
