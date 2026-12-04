/**
 * Thali AI — free-scan quota and cache keys.
 *
 * Free accounts get three *successful* AI scans per calendar day, resetting
 * at midnight India Standard Time. The day boundary is fixed at UTC+05:30
 * (IST has no daylight saving), so the same key comes out of the browser,
 * the action and the tests.
 *
 * Failed, cached and needs-clarification results never count against quota:
 * only a row recorded with status "success" is counted.
 */

export const FREE_SCANS_PER_DAY = 3;
export const IST_OFFSET_MINUTES = 330;
const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar day in IST as YYYY-MM-DD. */
export function istDateKey(ms: number): string {
  const shifted = new Date(ms + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Epoch ms of the next IST midnight — when the free counter resets. */
export function nextIstMidnight(ms: number): number {
  const shifted = ms + IST_OFFSET_MS;
  const nextShifted = Math.floor(shifted / DAY_MS) * DAY_MS + DAY_MS;
  return nextShifted - IST_OFFSET_MS;
}

export interface QuotaState {
  /** Successful scans used today. */
  used: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  unlimited: boolean;
  /**
   * Guest (anonymous) accounts keep every non-AI feature but cannot run photo
   * scans: one device can mint unlimited anonymous accounts, so AI access
   * requires an email. The UI reads this to show the upgrade prompt instead of
   * a camera.
   */
  requires_email: boolean;
  /** Epoch ms of the IST midnight reset, shown as "resets in …". */
  resets_at: number;
  date_key: string;
}

/** Anything logged for a day other than this one is ignored. */
export function countSuccessfulScansToday(
  rows: { status: string; date_key: string }[],
  todayKey: string,
): number {
  return rows.filter((row) => row.status === "success" && row.date_key === todayKey)
    .length;
}

export function quotaState({
  used,
  isPro,
  now,
  limit = FREE_SCANS_PER_DAY,
  isGuest = false,
}: {
  used: number;
  isPro: boolean;
  now: number;
  limit?: number;
  isGuest?: boolean;
}): QuotaState {
  const safeUsed = Number.isFinite(used) ? Math.max(0, Math.round(used)) : 0;
  return {
    used: safeUsed,
    limit,
    remaining: isPro ? limit : Math.max(limit - safeUsed, 0),
    isPro,
    unlimited: isPro,
    requires_email: isGuest,
    resets_at: nextIstMidnight(now),
    date_key: istDateKey(now),
  };
}

/** False for guests, for exhausted free scans, and mid-session sign-outs. */
export function canScan(state: QuotaState): boolean {
  if (state.requires_email) return false;
  return state.unlimited || state.remaining > 0;
}

/** Friendly copy for the guest gate — shown instead of the camera. */
export const GUEST_SCAN_MESSAGE =
  "Photo scans need an email account so we can keep them fair and affordable for everyone. Add your email and your three free daily scans are unlocked.";

/** Abuse guard that also applies to Pro: 30 analyses in any rolling hour. */
export const SCANS_PER_HOUR = 30;

/** True when the user has already used the hourly allowance. */
export function isRateLimited(
  recentScanTimes: number[],
  now: number,
  limit = SCANS_PER_HOUR,
): boolean {
  const windowStart = now - 60 * 60 * 1000;
  const inWindow = recentScanTimes.filter((time) => time > windowStart).length;
  return inWindow >= limit;
}

/** Cache is keyed on the photo plus diet and context, not on the user. */
export function scanCacheKey(
  imageHash: string,
  dietType: string,
  context: string,
): string {
  return `${imageHash}:${dietType}:${context}`;
}

/** Human-friendly "resets at midnight IST" copy. */
export function quotaResetLabel(state: QuotaState): string {
  const minutes = Math.max(
    1,
    Math.round((state.resets_at - Date.now()) / 60000),
  );
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours <= 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}
