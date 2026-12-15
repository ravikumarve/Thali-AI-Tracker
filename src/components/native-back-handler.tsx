import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router";

const SECONDARY_APP_ROUTES = new Set([
  "/scan",
  "/log",
  "/progress",
  "/settings",
  "/admin",
]);

/**
 * Intercepts Android hardware back button / edge-swipe gestures inside
 * Capacitor so pressing Back navigates within the app instead of immediately
 * minimizing the activity.
 */
export function NativeBackHandler() {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();

  const routeKey = `${location.pathname}${location.search}`;
  const latestLocation = useRef({
    pathname: location.pathname,
    search: location.search,
  });
  const stackRef = useRef<string[]>([routeKey]);

  useEffect(() => {
    latestLocation.current = {
      pathname: location.pathname,
      search: location.search,
    };

    const stack = stackRef.current;
    if (location.pathname === "/today" && stack.some((r) => r === "/auth" || r === "/onboarding")) {
      // Never pop back into sign-in or onboarding once inside the app shell.
      stackRef.current = [routeKey];
      return;
    }

    if (navigationType === "REPLACE") {
      stack[Math.max(0, stack.length - 1)] = routeKey;
    } else if (navigationType === "PUSH") {
      if (stack[stack.length - 1] !== routeKey) {
        stack.push(routeKey);
      }
    } else if (navigationType === "POP") {
      const existingIndex = stack.lastIndexOf(routeKey);
      if (existingIndex >= 0) {
        stackRef.current = stack.slice(0, existingIndex + 1);
      } else if (stack.length > 1) {
        stack.pop();
      }
    }
  }, [location.pathname, location.search, navigationType, routeKey]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = App.addListener("backButton", ({ canGoBack }) => {
      const openDialog = document.querySelector(
        '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
      );
      if (openDialog) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        return;
      }

      const { pathname, search } = latestLocation.current;

      if (pathname === "/onboarding") {
        const stepBack = document.querySelector<HTMLButtonElement>(
          "[data-onboarding-back]:not(:disabled)",
        );
        if (stepBack) {
          stepBack.click();
          return;
        }
        void App.minimizeApp();
        return;
      }

      const isUpgradeAuth =
        pathname === "/auth" && new URLSearchParams(search).get("upgrade") === "1";

      if (pathname === "/today" || (pathname === "/auth" && !isUpgradeAuth)) {
        void App.minimizeApp();
        return;
      }

      if (stackRef.current.length > 1) {
        navigate(-1);
        return;
      }

      if (SECONDARY_APP_ROUTES.has(pathname) || isUpgradeAuth) {
        navigate("/today", { replace: true });
        return;
      }

      if (canGoBack) {
        window.history.back();
        return;
      }

      void App.minimizeApp();
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [navigate]);

  return null;
}
