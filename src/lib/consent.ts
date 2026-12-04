/**
 * India DPDP consent — one version string, one set of points, shared by the
 * consent card, Settings and the server-side scan gate.
 *
 * The terms changed (third-party AI processing is now named explicitly), so the
 * version moved to v2. Accounts that agreed to v1 are asked again before their
 * next photo scan, which is the point of versioning consent.
 */

export const CONSENT_VERSION = "2026-10-dpdp-v2";

export interface ConsentPoint {
  title: string;
  body: string;
}

export const CONSENT_POINTS: ConsentPoint[] = [
  {
    title: "What we collect",
    body: "Your email, profile, goal, meal entries, weight logs and the meal photos you scan.",
  },
  {
    title: "How photos are processed",
    body: "Meal photos are sent to a third-party AI provider, Google Gemini, to estimate calories and macros. The photo is processed in memory and deleted right after analysis unless you switch on photo retention in Settings.",
  },
  {
    title: "Why we process it",
    body: "To estimate nutrition, show your daily targets and progress, and enforce free-plan limits.",
  },
  {
    title: "Your choices",
    body: "You can withdraw consent any time by turning off photo retention or deleting your account, which erases your data.",
  },
];

/** True when the saved consent is current. */
export function hasCurrentConsent(
  profile: { consent_at?: number; consent_version?: string } | null | undefined,
): boolean {
  return Boolean(profile?.consent_at) && profile?.consent_version === CONSENT_VERSION;
}
