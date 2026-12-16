import { AppShell } from "@/components/app/app-shell";
import { PageHeader } from "@/components/app/page-header";
import { PaywallSheet } from "@/components/paywall-sheet";
import { ScanResultView } from "@/components/scan/scan-result";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CONSENT_POINTS, hasCurrentConsent } from "@/lib/consent";
import { prepareImage, type PreparedImage } from "@/lib/image";
import { canScan } from "@/lib/quota";
import {
  clearPendingScan,
  loadPendingScan,
  savePendingScan,
  type PendingScan,
} from "@/lib/scan-queue";
import {
  SCAN_CONTEXT_OPTIONS,
  type ScanContext,
  type ScanResult,
} from "@/lib/scan";
import { cn } from "@/lib/utils";
import { useAction, useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  Camera,
  CheckCircle2,
  CloudOff,
  Crown,
  ImagePlus,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

type Stage = "capture" | "preview" | "loading" | "result" | "clarify";

const LOADING_STEPS = [
  "Looking at your plate…",
  "Separating each dish…",
  "Sizing katoris and rotis…",
  "Checking reference ranges…",
];

interface ActiveResult {
  result: ScanResult;
  cached: boolean;
  imageId: string | null;
}

function ScanError({
  title,
  body,
  onRetry,
  retryLabel = "Try again",
  linkTo,
  linkLabel,
}: {
  title: string;
  body: string;
  onRetry?: () => void;
  retryLabel?: string;
  linkTo?: string;
  linkLabel?: string;
}) {
  return (
    <div className="rounded-2xl bg-clay-rose/60 p-4 text-clay-cocoa dark:text-foreground">
      <p className="font-display text-sm font-extrabold">{title}</p>
      <p className="mt-1 text-xs leading-5">{body}</p>
      {onRetry || linkTo ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {onRetry ? (
            <Button className="h-9" size="sm" onClick={onRetry}>
              <RefreshCw className="size-3.5" /> {retryLabel}
            </Button>
          ) : null}
          {linkTo && linkLabel ? (
            <Button asChild size="sm" variant="secondary" className="h-9">
              <Link to={linkTo}>{linkLabel}</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function Scan() {
  const quota = useQuery(api.analyzeMeal.quota);
  const profile = useQuery(api.profiles.mine);
  const analyze = useAction(api.analyzeMeal.analyze);
  const saveMeal = useMutation(api.meals.save);
  const recordConsent = useMutation(api.profiles.recordConsent);
  const trackEvent = useMutation(api.analytics.track);
  const navigate = useNavigate();
  const [consentBusy, setConsentBusy] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<Stage>("capture");
  const [context, setContext] = useState<ScanContext>("home_cooked");
  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [active, setActive] = useState<ActiveResult | null>(null);
  const [clarifyReason, setClarifyReason] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<{
    title: string;
    body: string;
    retryable: boolean;
  } | null>(null);
  const [loadingStep, setLoadingStep] = useState(0);
  const [pending, setPending] = useState<PendingScan | null>(() =>
    loadPendingScan(),
  );
  const retryingRef = useRef(false);

  useEffect(() => {
    setPending(loadPendingScan());
  }, []);

  useEffect(() => {
    if (stage !== "loading") return;
    setLoadingStep(0);
    const timer = setInterval(() => {
      setLoadingStep((step) => (step + 1) % LOADING_STEPS.length);
    }, 1400);
    return () => clearInterval(timer);
  }, [stage]);

  const runAnalysis = async (
    image: { base64: string; hash: string },
    scanContext: ScanContext,
  ) => {
    setCaptureError(null);

    // Known-offline: park the photo instead of spinning on a dead request.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const queued = savePendingScan({
        base64: image.base64,
        hash: image.hash,
        context: scanContext,
        queued_at: Date.now(),
      });
      setPending(loadPendingScan());
      setStage(prepared ? "preview" : "capture");
      setCaptureError({
        title: queued ? "Saved for when you're back online" : "You're offline",
        body: queued
          ? "Your photo is stored on this device. Tap Retry upload when you have signal — nothing was sent."
          : "We could not store the photo on this device. Please try again with a connection.",
        retryable: true,
      });
      return;
    }

    setStage("loading");
    try {
      const response = await analyze({
        image_base64: image.base64,
        image_hash: image.hash,
        context: scanContext,
        mime_type: "image/jpeg",
      });

      if (response.status === "ok") {
        setActive({
          result: response.result,
          cached: response.cached,
          imageId: response.image_id,
        });
        clearPendingScan();
        setPending(null);
        setStage("result");
        return;
      }

      if (response.status === "needs_clarification") {
        setClarifyReason(response.reason);
        setStage("clarify");
        return;
      }

      if (response.status === "quota_exceeded") {
        setStage("capture");
        void trackEvent({
          event: "scan_limit_hit",
          source: "scan_limit",
        }).catch(() => {});
        setPaywallOpen(true);
        setCaptureError({
          title: "Today's free scans are used up",
          body: response.message,
          retryable: false,
        });
        return;
      }

      if (response.status === "account_required") {
        setStage("capture");
        setCaptureError({
          title: "Photo scans need an email",
          body: response.message,
          retryable: false,
        });
        return;
      }

      if (response.status === "budget_reached") {
        setStage("capture");
        setCaptureError({
          title: "Photo scans are paused for today",
          body: response.message,
          retryable: false,
        });
        return;
      }

      if (response.status === "consent_required") {
        setStage("capture");
        setCaptureError({
          title: "One consent step first",
          body: response.message,
          retryable: false,
        });
        return;
      }

      setStage(prepared ? "preview" : "capture");
      setCaptureError({
        title: "That scan did not finish",
        body: response.message,
        retryable: response.retryable,
      });
    } catch {
      // Almost always a dropped connection: park the photo for later.
      const queued = savePendingScan({
        base64: image.base64,
        hash: image.hash,
        context: scanContext,
        queued_at: Date.now(),
      });
      setPending(loadPendingScan());
      setStage("capture");
      setCaptureError({
        title: queued ? "Saved for when you're back online" : "Connection lost",
        body: queued
          ? "Your photo is stored on this device. Tap Retry upload when you have signal — nothing was sent."
          : "We could not reach Thali AI. Please check your connection and try again.",
        retryable: true,
      });
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setPreparing(true);
    setCaptureError(null);
    try {
      const image = await prepareImage(file);
      setPrepared(image);
      setStage("preview");
    } catch (error) {
      setCaptureError({
        title: "That photo could not be used",
        body:
          error instanceof Error
            ? error.message
            : "Please choose another photo of your meal.",
        retryable: false,
      });
    } finally {
      setPreparing(false);
    }
  };

  const retryPending = async () => {
    const queued = pending;
    if (!queued || retryingRef.current) return;
    retryingRef.current = true;
    try {
      setPrepared(null);
      await runAnalysis(queued, queued.context);
    } finally {
      retryingRef.current = false;
    }
  };

  useEffect(() => {
    const goOnline = () => {
      if (!pending) return;
      void retryPending();
    };
    window.addEventListener("online", goOnline);
    return () => window.removeEventListener("online", goOnline);
    // retryPending is stable enough for this listener; re-binding on pending
    // changes keeps the captured queue entry current.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const handleSave = async ({
    items,
    slot,
  }: {
    items: ScanResult["items"];
    slot: "breakfast" | "lunch" | "snack" | "dinner";
  }) => {
    setSaving(true);
    setSaveError(null);
    try {
      await saveMeal({
        client_id: crypto.randomUUID(),
        slot,
        source: "scan",
        items: items.map((item) => ({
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
          reference_note: item.reference_note ?? undefined,
        })),
        image_id: active?.imageId
          ? (active.imageId as Id<"_storage">)
          : undefined,
        needs_review: items.some((item) => item.flagged || item.diet_flag),
      });
      toast.success("Meal saved. Your day just got more accurate.");
      navigate("/today");
    } catch {
      setSaveError(
        "That meal could not be saved. Check your connection and try again.",
      );
      setSaving(false);
    }
  };

  const reset = () => {
    setPrepared(null);
    setActive(null);
    setClarifyReason(null);
    setSaveError(null);
    setStage("capture");
  };

  const isGuest = quota?.requires_email === true;
  const limitReached = Boolean(quota && !isGuest && !canScan(quota));
  // DPDP: a photo is not uploaded until consent is recorded for these terms.
  const consentOk = hasCurrentConsent(profile);

  const acceptConsent = async () => {
    setConsentBusy(true);
    try {
      await recordConsent({ accepted: true });
      toast.success("Thanks — you can now scan your first plate.");
    } catch {
      toast.error("Could not record consent. Please try again.");
    } finally {
      setConsentBusy(false);
    }
  };

  const scansLeftCopy = quota && !isGuest
    ? quota.unlimited
      ? "Pro · unlimited scans"
      : `${quota.remaining} of ${quota.limit} free scans left today`
    : null;

  return (
    <AppShell active="scan">
      <PageHeader
        eyebrow="Photo · one hand"
        title="Scan your thali"
        description="Photograph the plate. Every dish comes back with Indian portions, calories and macros you can fix before saving."
      />

      {stage === "result" && active ? (
        <ScanResultView
          result={active.result}
          context={context}
          cached={active.cached}
          saving={saving}
          error={saveError}
          onSave={handleSave}
          onRetake={reset}
        />
      ) : stage === "loading" ? (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-lg overflow-hidden p-6"
        >
          <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] bg-[var(--clay-inset-bg)]">
            {prepared ? (
              <img
                src={prepared.dataUrl}
                alt="Your meal"
                className="size-full object-cover"
              />
            ) : (
              <div className="grid size-full place-items-center text-5xl">🍛</div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-clay-cocoa/60 to-transparent" />
            <div className="absolute inset-x-4 bottom-4 flex items-center gap-2 text-xs font-bold text-white">
              <Loader2 className="size-4 animate-spin" />
              Reading your thali…
            </div>
            <ScanLine className="absolute inset-x-6 top-1/2 size-8 animate-pulse text-white/80" />
          </div>

          <ul className="mt-4 space-y-2">
            {LOADING_STEPS.map((step, index) => (
              <li
                key={step}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold",
                  index < loadingStep
                    ? "bg-muted/60 text-muted-foreground"
                    : index === loadingStep
                      ? "bg-clay-butter/70 text-clay-cocoa dark:text-foreground"
                      : "text-muted-foreground/60",
                )}
              >
                {index < loadingStep ? (
                  <CheckCircle2 className="size-4" />
                ) : index === loadingStep ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                {step}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
            This usually takes 5–10 seconds. The photo is deleted right after
            analysis unless you turned on photo retention in Settings.
          </p>
        </motion.section>
      ) : stage === "clarify" ? (
        <section className="clay-lg p-6 text-center">
          <span className="text-4xl" aria-hidden>
            🔍
          </span>
          <h2 className="mt-2 font-display text-xl font-extrabold">
            Let's try that again
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {clarifyReason ??
              "We could not read a meal clearly. Try again with the whole plate in frame and a little more light."}
          </p>
          <p className="mt-2 text-[11px] font-semibold text-muted-foreground">
            This scan was not counted against your free limit.
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Button onClick={reset}>
              <RotateCcw className="size-4" /> Retake photo
            </Button>
            <Button asChild variant="secondary">
              <Link to="/today">Back to today</Link>
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="clay-lg p-5"
          >
            {stage === "preview" && prepared ? (
              <>
                <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem]">
                  <img
                    src={prepared.dataUrl}
                    alt="Your meal, ready to analyze"
                    className="size-full object-cover"
                  />
                  <span className="clay-pill absolute left-3 top-3 bg-card/95 px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    {prepared.width}×{prepared.height} ·{" "}
                    {Math.round(prepared.bytes / 1024)} KB
                  </span>
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    onClick={() => void runAnalysis(prepared, context)}
                  >
                    <Sparkles className="size-4" /> Analyze thali
                  </Button>
                  <Button variant="secondary" onClick={reset}>
                    <RotateCcw className="size-4" /> Retake
                  </Button>
                </div>
              </>
            ) : quota === undefined || profile === undefined ? (
              <div className="grid aspect-[4/3] w-full place-items-center rounded-[1.75rem] bg-[var(--clay-inset-bg)] shadow-[var(--clay-shadow-inset)]">
                <Loader2 className="size-5 animate-spin text-primary" />
              </div>
            ) : !consentOk ? (
              <div className="rounded-[1.75rem] bg-[var(--clay-inset-bg)] p-5 shadow-[var(--clay-shadow-inset)]">
                <span className="text-4xl" aria-hidden>
                  🛡️
                </span>
                <h2 className="mt-2 font-display text-lg font-extrabold">
                  One consent step before your first scan
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {profile?.consent_at
                    ? "Our privacy terms changed — the new notice names the AI provider. Please confirm it before your next scan."
                    : "Nothing leaves your phone until you agree to this. It takes one tap."}
                </p>
                <ul className="mt-3 space-y-1.5 text-left text-[11px] leading-5 text-muted-foreground">
                  {CONSENT_POINTS.map((point) => (
                    <li key={point.title}>
                      <strong className="text-foreground">{point.title}:</strong>{" "}
                      {point.body}
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-4 w-full"
                  onClick={() => void acceptConsent()}
                  disabled={consentBusy}
                >
                  {consentBusy ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Recording
                    </>
                  ) : (
                    "I understand & agree"
                  )}
                </Button>
                <Button asChild variant="secondary" className="mt-2 w-full">
                  <Link to="/settings">Read the full privacy summary</Link>
                </Button>
              </div>
            ) : isGuest ? (
              <div className="rounded-[1.75rem] bg-[var(--clay-inset-bg)] p-6 text-center shadow-[var(--clay-shadow-inset)]">
                <span className="text-4xl" aria-hidden>
                  ✉️
                </span>
                <h2 className="mt-2 font-display text-lg font-extrabold">
                  Add your email to scan
                </h2>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
                  You are signed in as a guest. Photo scans call a paid AI model,
                  so they need an email account — one six-digit code, no
                  password, and your three free scans are unlocked.
                </p>
                <Button asChild className="mt-4 w-full">
                  <Link to="/auth?returnTo=%2Fscan&upgrade=1">
                    <Mail className="size-4" /> Add your email
                  </Link>
                </Button>
                <Button asChild variant="secondary" className="mt-2 w-full">
                  <Link to="/today">Keep logging by hand</Link>
                </Button>
              </div>
            ) : limitReached ? (
              <div className="rounded-[1.75rem] bg-[var(--clay-inset-bg)] p-6 text-center shadow-[var(--clay-shadow-inset)]">
                <Crown className="mx-auto size-9 text-primary" />
                <h2 className="mt-2 font-display text-lg font-extrabold">
                  Today&apos;s 3 free scans are used up
                </h2>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
                  Free scans reset at midnight IST, or unlock unlimited AI scans
                  with Thali Pro (3-day free trial).
                </p>
                <Button
                  type="button"
                  className="mt-4 w-full"
                  onClick={() => {
                    void trackEvent({
                      event: "scan_limit_hit",
                      source: "scan_limit",
                    }).catch(() => {});
                    setPaywallOpen(true);
                  }}
                >
                  <Crown className="size-4" /> Unlock Thali Pro
                </Button>
                <Button asChild variant="secondary" className="mt-2 w-full">
                  <Link to="/today">Log it manually</Link>
                </Button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => cameraInput.current?.click()}
                  className="clay-press relative flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-[1.75rem] bg-[var(--clay-inset-bg)] text-center shadow-[var(--clay-shadow-inset)]"
                >
                  <span className="text-5xl" aria-hidden>
                    🍛
                  </span>
                  <span className="font-display text-lg font-extrabold">
                    Point at your plate
                  </span>                    <span className="max-w-[16rem] text-xs leading-5 text-muted-foreground">
                    Tap to open the camera. A thali is read as separate dishes:
                    dal, sabzi, roti, rice, curd, salad.
                  </span>
                  {preparing ? (
                    <span className="absolute inset-0 grid place-items-center bg-card/70 text-xs font-bold">
                      <Loader2 className="size-5 animate-spin text-primary" />
                    </span>
                  ) : null}
                </button>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    onClick={() => cameraInput.current?.click()}
                    disabled={preparing}
                  >
                    <Camera className="size-4" /> Take photo
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() => galleryInput.current?.click()}
                    disabled={preparing}
                  >
                    <ImagePlus className="size-4" /> From gallery
                  </Button>
                </div>

                {scansLeftCopy ? (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-muted-foreground">
                    <span>{scansLeftCopy} · resets at midnight IST</span>
                    {!quota?.unlimited ? (
                      <button
                        type="button"
                        onClick={() => setPaywallOpen(true)}
                        className="font-bold text-primary underline underline-offset-2"
                      >
                        Go Pro
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}                {stage === "capture" ? (
                  <p className="mt-3 text-center text-[11px] leading-5 text-muted-foreground">
                    Camera blocked? Use “From gallery” — or enable camera access
                    in your device settings.
                  </p>
                ) : null}

                <input
                  ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <input
              ref={galleryInput}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />

            {captureError ? (
              <div className="mt-4">
                <ScanError
                  title={captureError.title}
                  body={captureError.body}
                  onRetry={
                    captureError.retryable
                      ? pending
                        ? () => void retryPending()
                        : prepared
                          ? () => void runAnalysis(prepared, context)
                          : undefined
                      : undefined
                  }
                  retryLabel={pending ? "Retry upload" : "Try again"}
                  linkTo={captureError.retryable ? undefined : "/today"}
                  linkLabel={captureError.retryable ? undefined : "Log it manually"}
                />
              </div>
            ) : null}

            {pending && !captureError ? (
              <div className="mt-4 rounded-2xl bg-clay-butter/60 p-4 text-clay-cocoa dark:text-foreground">
                <p className="flex items-center gap-2 font-display text-sm font-extrabold">
                  <CloudOff className="size-4" /> One scan waiting to upload
                </p>
                <p className="mt-1 text-xs leading-5">
                  Saved on this device since{" "}
                  {new Date(pending.queued_at).toLocaleTimeString("en-IN", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                  .
                </p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" className="h-9" onClick={() => void retryPending()}>
                    <RefreshCw className="size-3.5" /> Retry upload
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-9"
                    onClick={() => {
                      clearPendingScan();
                      setPending(null);
                    }}
                  >
                    Discard
                  </Button>
                </div>
              </div>
            ) : null}
          </motion.div>

          <div className="space-y-5">
            <section className="clay p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Where are you eating?
              </p>
              <h2 className="mt-1 font-display text-lg font-extrabold">
                Cooking context
              </h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Restaurant and street food get more ghee and oil in the
                estimate.
              </p>
              <div className="mt-3 grid gap-2" role="group" aria-label="Cooking context">
                {SCAN_CONTEXT_OPTIONS.map((option) => {
                  const isActive = context === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setContext(option.value)}
                      aria-pressed={isActive}
                      className={cn(
                        "clay-press flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                          : "bg-card text-foreground shadow-[var(--clay-shadow-sm)]",
                      )}
                    >
                      <span>
                        <span className="block text-xs font-bold">
                          {option.label}
                        </span>
                        <span
                          className={cn(
                            "block text-[10px] font-semibold",
                            isActive
                              ? "text-primary-foreground/80"
                              : "text-muted-foreground",
                          )}
                        >
                          {option.hint}
                        </span>
                      </span>
                      {isActive ? <CheckCircle2 className="size-4" /> : null}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="clay p-5">
              <div className="flex items-center gap-2">
                <Lock className="size-4 text-primary" />
                <h2 className="font-display text-base font-extrabold">
                  Private by default
                </h2>
              </div>
              <ul className="mt-2 space-y-1.5 text-xs leading-5 text-muted-foreground">
                <li>· Photos are compressed to 1024 px on your phone.</li>
                <li>· Analysed on our server; deleted straight after.</li>
                <li>· Photos only upload after you tap Analyze.</li>
                <li>· Camera access is only used for the photo you take.</li>
              </ul>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-5 text-muted-foreground">
                <WifiOff className="mt-0.5 size-3.5 shrink-0" />
                No signal? The photo waits on your device and retries when you
                are back online.
              </p>
            </section>
          </div>
        </div>
      )}

      <p className="mt-6 text-center text-[11px] leading-5 text-muted-foreground">
        AI estimate, not medical advice. Values move with recipe, oil and
        portion size.
      </p>

      <PaywallSheet
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        source="scan_limit"
      />
    </AppShell>
  );
}
