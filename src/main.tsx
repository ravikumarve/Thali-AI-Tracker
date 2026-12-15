import '@vly-ai/integrations';
import { Toaster } from "@/components/ui/sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { NativeBackHandler } from "@/components/native-back-handler";
import { RequireOnboarding } from "@/components/require-onboarding";
import { Capacitor } from "@capacitor/core";
import { VlyToolbar } from "../vly-toolbar-readonly.tsx";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { ThemeProvider } from "next-themes";
import React, { StrictMode, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import "./index.css";

// Lazy load route components for better code splitting
const Landing = lazy(() => import("./pages/Landing.tsx"));
const AuthPage = lazy(() => import("./pages/Auth.tsx"));
const OnboardingPage = lazy(() => import("./pages/Onboarding.tsx"));
const TodayPage = lazy(() => import("./pages/app/Today.tsx"));
const ScanPage = lazy(() => import("./pages/app/Scan.tsx"));
const LogPage = lazy(() => import("./pages/app/Log.tsx"));
const ProgressPage = lazy(() => import("./pages/app/Progress.tsx"));
const SettingsPage = lazy(() => import("./pages/app/Settings.tsx"));
const AdminPage = lazy(() => import("./pages/Admin.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

// Simple loading fallback for route transitions
function RouteLoading() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="clay flex items-center gap-3 px-6 py-5">
        <span className="size-2.5 animate-pulse rounded-full bg-primary" />
        <span className="text-sm font-semibold text-muted-foreground">
          Plating up…
        </span>
      </div>
    </div>
  );
}

/** Silent error boundary — if VlyToolbar crashes it renders nothing instead of
 *  crashing the whole app (e.g. hook errors in the browser runtime). */
class ToolbarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn("[VlyToolbar] Caught error, toolbar disabled:", err.message);
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Hard guard so runtime errors never leave the preview as a blank page. */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; stack: string }
> {
  state = { hasError: false, message: "", stack: "" };
  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error.message || "Unknown runtime error",
      stack: error.stack || "",
    };
  }
  componentDidCatch(err: Error) {
    console.error("[Preview] Root crash:", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
          <div className="clay max-w-lg p-6 text-center">
            <p className="text-sm font-semibold">Preview runtime error</p>
            <p className="mt-2 break-words text-xs text-muted-foreground">
              {this.state.message}
            </p>
            {this.state.stack && (
              <pre className="mt-3 max-h-40 overflow-auto rounded-2xl border border-border/60 p-2 text-left text-[10px] leading-4 text-muted-foreground/80">
                {this.state.stack}
              </pre>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

function RouteSyncer() {
  const location = useLocation();
  useEffect(() => {
    window.parent.postMessage(
      { type: "iframe-route-change", path: location.pathname },
      "*",
    );
  }, [location.pathname]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "navigate") {
        if (event.data.direction === "back") window.history.back();
        if (event.data.direction === "forward") window.history.forward();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <RootErrorBoundary>
        <ToolbarErrorBoundary>
          <VlyToolbar />
        </ToolbarErrorBoundary>
        <ConvexAuthProvider client={convex}>
          <BrowserRouter>
            <NativeBackHandler />
            <RouteSyncer />
            <Suspense fallback={<RouteLoading />}>
              <Routes>
                <Route
                  path="/"
                  element={
                    Capacitor.isNativePlatform() ? (
                      <Navigate to="/today" replace />
                    ) : (
                      <Landing />
                    )
                  }
                />
                <Route
                  path="/auth"
                  element={<AuthPage redirectAfterAuth="/today" />}
                />
                <Route
                  path="/onboarding"
                  element={
                    <RequireAuth
                      title="Sign in to build your plan"
                      description="Your goal, diet and calorie target are saved to your account."
                    >
                      <OnboardingPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/today"
                  element={
                    <RequireAuth
                      title="Sign in to open your day"
                      description="Your meals, calorie targets and progress are tied to your account."
                    >
                      <RequireOnboarding>
                        <TodayPage />
                      </RequireOnboarding>
                    </RequireAuth>
                  }
                />
                <Route
                  path="/scan"
                  element={
                    <RequireAuth
                      title="Sign in to scan a meal"
                      description="AI scans, saved thalis and your daily log live here."
                    >
                      <RequireOnboarding>
                        <ScanPage />
                      </RequireOnboarding>
                    </RequireAuth>
                  }
                />
                <Route
                  path="/log"
                  element={
                    <RequireAuth
                      title="Sign in to log a meal"
                      description="Text, voice and catalogue logging live with your daily diary."
                    >
                      <RequireOnboarding>
                        <LogPage />
                      </RequireOnboarding>
                    </RequireAuth>
                  }
                />
                <Route
                  path="/progress"
                  element={
                    <RequireAuth
                      title="Sign in to see progress"
                      description="Weight trends and streaks are private to your account."
                    >
                      <RequireOnboarding>
                        <ProgressPage />
                      </RequireOnboarding>
                    </RequireAuth>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <RequireAuth
                      title="Sign in to manage your account"
                      description="Profile, privacy and subscription settings are private to you."
                    >
                      <RequireOnboarding>
                        <SettingsPage />
                      </RequireOnboarding>
                    </RequireAuth>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <RequireAuth
                      title="Sign in to view scan usage"
                      description="Deployment admins only."
                    >
                      <AdminPage />
                    </RequireAuth>
                  }
                />
                <Route path="/dashboard" element={<Navigate to="/today" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
          <Toaster />
        </ConvexAuthProvider>
      </RootErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
);
