import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate } from "react-router";

/**
 * Sends signed-in users without a completed plan to onboarding. The
 * `onboarding` route itself is not wrapped, so there is no redirect loop.
 */
export function RequireOnboarding({ children }: { children: ReactNode }) {
  const profile = useQuery(api.profiles.mine);

  if (profile === undefined) {
    return (
      <main className="grid min-h-screen place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  if (!profile || !profile.onboarded_at) {
    return <Navigate to="/onboarding" replace />;
  }

  return children;
}
