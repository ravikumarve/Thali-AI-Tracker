import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { useAuth } from "@/hooks/use-auth";
import { Capacitor } from "@capacitor/core";
import {
  ArrowRight,
  Check,
  Loader2,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

interface AuthProps {
  redirectAfterAuth?: string;
}

/**
 * Guest sign-in is a development convenience only. Production builds sign in
 * with an email code, which is also what AI scans require.
 */
const ALLOW_GUEST = import.meta.env.VITE_ALLOW_GUEST === "true";

function resolveRedirectAfterAuth(
  returnTo: string | null,
  fallback = "/today",
) {
  if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
    return returnTo;
  }
  return fallback;
}

function Auth({ redirectAfterAuth }: AuthProps = {}) {
  const { isLoading: authLoading, isAuthenticated, signIn, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = resolveRedirectAfterAuth(
    searchParams.get("returnTo"),
    redirectAfterAuth,
  );
  // Guests are sent here from the scan gate to attach an email. They are
  // already signed in, so the usual "bounce authenticated users away" effect
  // would push them straight back before they could enter a code.
  const isUpgrade = searchParams.get("upgrade") === "1";
  const isGuest = user?.isAnonymous === true;
  const [step, setStep] = useState<"signIn" | { email: string }>("signIn");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    if (isUpgrade && isGuest) return;
    navigate(redirect, { replace: true });
  }, [authLoading, isAuthenticated, isGuest, isUpgrade, navigate, redirect]);

  const handleEmailSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const formData = new FormData(event.currentTarget);
      await signIn("email-otp", formData);
      setStep({ email: String(formData.get("email") ?? "") });
    } catch (err) {
      console.error("Email sign-in error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to send verification code. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const formData = new FormData(event.currentTarget);
      await signIn("email-otp", formData);
      // Upgrade: the effect keeps the old guest session on this page, so move
      // on explicitly once the new session is confirmed.
      if (isUpgrade) navigate(redirect, { replace: true });
    } catch (err) {
      console.error("OTP verification error:", err);
      setError("That code did not work. Check the email and try again.");
      setOtp("");
      setIsLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await signIn("anonymous");
    } catch (err) {
      console.error("Guest login error:", err);
      setError("Guest sign-in is unavailable right now. Try email instead.");
      setIsLoading(false);
    }
  };

  if (authLoading) {
    return (
      <main className="grid min-h-screen place-items-center">
        <div className="clay flex items-center gap-3 px-6 py-5">
          <Loader2 className="size-5 animate-spin text-primary" />
          <p className="text-sm font-semibold text-muted-foreground">
Opening Thali AI…
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="relative min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] w-full max-w-6xl items-center gap-10 lg:grid-cols-2">
        {/* Story panel */}
        <section className="hidden lg:block">
          <Link to="/" className="inline-flex items-center gap-3">
            <BrandMark className="size-12" />
            <span className="font-display text-2xl font-extrabold">Thali AI</span>
          </Link>

          <h1 className="mt-8 font-display text-4xl font-extrabold leading-tight text-balance">
            Your thali, understood.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
            Calories and macros for Indian food, measured in the portions you
            actually serve — katori, roti, ladle and plate, priced in rupees.
          </p>

          <div className="clay-lg relative mt-8 overflow-hidden p-6">
            <div className="clay-blob -right-10 -top-10 size-36 bg-clay-mint" aria-hidden />
            <div className="relative flex items-center gap-4">
              <div className="grid size-20 shrink-0 place-items-center rounded-full bg-[var(--clay-inset-bg)] text-4xl shadow-[var(--clay-shadow-inset)]">
                🍛
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                  Today’s thali
                </p>
                <p className="font-display text-2xl font-extrabold">670 kcal</p>
                <p className="text-xs font-semibold text-muted-foreground">
                  2 roti · dal · paneer · salad
                </p>
              </div>
            </div>
            <div className="relative mt-5 space-y-2">
              {[
                "3 free AI scans a day on an email account",
                "Veg, vegan and Jain items flagged for your diet",
                "Photos deleted after analysis unless you opt in",
              ].map((item) => (
                <p key={item} className="flex items-start gap-2 text-xs font-semibold">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {item}
                </p>
              ))}
            </div>
          </div>

          <p className="mt-5 max-w-md text-[11px] leading-5 text-muted-foreground">
            Estimates only, not medical advice. Your data is processed under
            India’s DPDP Act; consent is recorded in settings.
          </p>
        </section>

        {/* Form panel */}
        <section className="w-full">
          <div className="mb-5 flex items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-2.5">
              <BrandMark className="size-10" />
              <span className="font-display text-xl font-extrabold">Thali AI</span>
            </Link>
            <ThemeToggle />
          </div>

          <div className="clay-lg relative overflow-hidden p-6 sm:p-8">
            <div className="clay-blob -right-16 -top-16 size-40 bg-clay-lavender" aria-hidden />
            <div className="relative">
              <span className="clay-pill inline-flex items-center gap-2 bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground shadow-[var(--clay-shadow-sm)]">
                <ShieldCheck className="size-3.5 text-primary" />
                Email code · no password
              </span>

              {step === "signIn" ? (
                <>
                  <h2 className="mt-4 font-display text-3xl font-extrabold">
                    {isUpgrade ? "Add your email" : "Welcome to Thali AI"}
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {isUpgrade
                      ? "Photo scans call a paid AI model, so they need an email account. Enter yours and we’ll send a six-digit code — no password. You’ll be signed in to an email account and can pick your plan again in one screen."
                      : "Enter your email and we’ll send a six-digit code — no password to remember. New accounts start with a three-minute setup, and then your daily plan is waiting."}
                  </p>

                  <form onSubmit={handleEmailSubmit} className="mt-6 space-y-3">
                    <label
                      htmlFor="email"
                      className="text-xs font-bold text-muted-foreground"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        placeholder="you@example.com"
                        className="pl-11"
                        autoComplete="email"
                        disabled={isLoading}
                        required
                      />
                    </div>
                    {error ? (
                      <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                        {error}
                      </p>
                    ) : null}
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Sending code
                        </>
                      ) : (
                        <>
                          Email me a code
                          <ArrowRight className="size-4" />
                        </>
                      )}
                    </Button>
                  </form>

                  {ALLOW_GUEST && !isUpgrade ? (
                    <>
                      <div className="my-5 flex items-center gap-3">
                        <div className="clay-divider flex-1" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                          dev only
                        </span>
                        <div className="clay-divider flex-1" />
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        className="w-full"
                        onClick={handleGuestLogin}
                        disabled={isLoading}
                      >
                        <UserRound className="size-4" />
                        Continue as guest (dev)
                      </Button>
                      <p className="mt-2 text-center text-[10px] leading-4 text-muted-foreground">
                        Guest accounts can browse and log by hand. Photo scans
                        need an email.
                      </p>
                    </>
                  ) : null}

                  <p className="mt-4 text-center text-[11px] leading-5 text-muted-foreground">
                    By continuing you agree to India’s DPDP consent notice. Meal
                    photos are analysed by Google Gemini and deleted after
                    analysis unless you opt in. Thali AI provides estimates only,
                    not medical advice.
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mt-4 font-display text-3xl font-extrabold">
                    Check your email
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    We sent a six-digit code to{" "}
                    <strong className="font-bold text-foreground">
                      {step.email}
                    </strong>
                    . It stays valid for 15 minutes.
                  </p>

                  <form onSubmit={handleOtpSubmit} className="mt-6 space-y-4">
                    <input type="hidden" name="email" value={step.email} />
                    <input type="hidden" name="code" value={otp} />

                    <div className="flex justify-center">
                      <InputOTP
                        value={otp}
                        onChange={setOtp}
                        maxLength={6}
                        disabled={isLoading}
                        autoFocus
                        onKeyDown={(event) => {
                          if (
                            event.key === "Enter" &&
                            otp.length === 6 &&
                            !isLoading
                          ) {
                            const form = (event.target as HTMLElement).closest("form");
                            form?.requestSubmit();
                          }
                        }}
                      >
                        <InputOTPGroup className="gap-2">
                          {Array.from({ length: 6 }).map((_, index) => (
                            <InputOTPSlot key={index} index={index} />
                          ))}
                        </InputOTPGroup>
                      </InputOTP>
                    </div>

                    {error ? (
                      <p className="rounded-xl bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive">
                        {error}
                      </p>
                    ) : null}

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={isLoading || otp.length !== 6}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Verifying
                        </>
                      ) : (
                        <>
                          Verify & continue
                          <ArrowRight className="size-4" />
                        </>
                      )}
                    </Button>
                    <div className="flex flex-col gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          setStep("signIn");
                          setOtp("");
                          setError(null);
                        }}
                        disabled={isLoading}
                      >
                        Use a different email
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>

          {Capacitor.isNativePlatform() ? null : (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              <Link to="/" className="font-semibold hover:text-foreground">
                ← Back to home
              </Link>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

export default function AuthPage(props: AuthProps) {
  return (
    <Suspense>
      <Auth {...props} />
    </Suspense>
  );
}
