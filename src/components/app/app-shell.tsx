import { api } from "@/convex/_generated/api";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { useMutation } from "convex/react";
import {
  Camera,
  Home,
  LogOut,
  PenLine,
  Settings2,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

type NavItem = { to: string; label: string; icon: LucideIcon };

const NAV: NavItem[] = [
  { to: "/today", label: "Today", icon: Home },
  { to: "/scan", label: "Scan", icon: Camera },
  { to: "/log", label: "Log", icon: PenLine },
  { to: "/progress", label: "Progress", icon: TrendingUp },
  { to: "/settings", label: "Settings", icon: Settings2 },
];

const PHASES = [
  "Foundation",
  "Onboarding",
  "AI scan",
  "Food DB",
  "Progress",
  "Paywall",
  "Ship",
];

const CURRENT_PHASE = 4;

function initials(name?: string | null) {
  if (!name) return "TA";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function AppShell({
  active,
  children,
}: {
  active: "today" | "scan" | "log" | "progress" | "settings";
  children: ReactNode;
}) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const ensureProfile = useMutation(api.profiles.ensure);

  // Idempotent: makes sure the signed-in user has a profile row.
  const userId = user?._id;
  useEffect(() => {
    if (!userId) return;
    void ensureProfile().catch(() => {
      // Auth gate already covers the signed-out case; a failure here should
      // never block the screen.
    });
  }, [userId, ensureProfile]);

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success("Signed out. See you at the next meal.");
      navigate("/");
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  };

  const displayName = user?.name?.trim() || "Thali friend";

  return (
    <div className="min-h-screen">
      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] p-4 lg:block">
        <div className="clay-lg flex h-full flex-col gap-6 p-5">
          <Link
            to="/"
            className="clay-press flex items-center gap-3 rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
            aria-label="Thali AI home"
          >
            <BrandMark className="size-11" />
            <span className="min-w-0">
              <span className="block font-display text-xl font-extrabold leading-tight">
                Thali AI
              </span>
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
AI nutrition for Indian food
              </span>
            </span>
          </Link>

          <nav className="flex flex-col gap-2" aria-label="Main">
            {NAV.map((item) => {
              const isActive = item.to === `/${active}`;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "clay-press flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <item.icon className="size-5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-4">
            <div className="clay-inset rounded-2xl p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Build progress
              </p>
              <p className="mt-1 font-display text-sm font-bold">
                Phase {CURRENT_PHASE} of 7 · {PHASES[CURRENT_PHASE - 1]}
              </p>
              <div className="mt-3 flex gap-1.5" aria-hidden>
                {PHASES.map((phase, index) => (
                  <span
                    key={phase}
                    className={cn(
                      "h-1.5 flex-1 rounded-full",
                      index < CURRENT_PHASE ? "bg-primary" : "bg-foreground/10",
                    )}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-clay-lavender font-display text-sm font-extrabold text-clay-cocoa">
                {initials(user?.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {user?.email ?? "Free plan"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="clay-sm clay-press grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="lg:pl-[280px]">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-background/75 px-4 py-3 backdrop-blur-md lg:hidden">
          <Link to="/" className="flex items-center gap-2" aria-label="Thali AI home">
            <BrandMark className="size-9" />
            <span className="font-display text-lg font-extrabold">Thali AI</span>
          </Link>
          <ThemeToggle />
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 pb-32 pt-2 sm:px-6 lg:pb-16 lg:pt-8">
          <div className="mb-6 hidden items-center justify-between lg:flex">
            <span className="clay-pill bg-card px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground shadow-[var(--clay-shadow-sm)]">
              Thali AI · Early access
            </span>
            <ThemeToggle />
          </div>
          {children}
        </div>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 px-4 pb-3 lg:hidden"
      >
        <div className="clay safe-bottom mx-auto flex max-w-md items-stretch gap-1 p-2">
          {NAV.map((item) => {
            const isActive = item.to === `/${active}`;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "clay-press flex flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-bold",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                    : "text-muted-foreground",
                )}
              >
                <item.icon
                  className={cn(
                    "size-5",
                    !isActive && item.to === "/scan" && "text-primary",
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
