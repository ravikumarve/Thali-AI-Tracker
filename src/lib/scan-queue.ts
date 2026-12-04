/**
 * One-slot offline queue for scans.
 *
 * If the phone loses signal after the photo is taken, the compressed image is
 * parked in localStorage (never more than one) and offered again when the
 * browser reports it is back online. Photos are removed as soon as a scan
 * succeeds or the user discards the queue entry.
 */

import type { ScanContext } from "./scan";

const STORAGE_KEY = "thali.pending-scan.v1";
/** localStorage is ~5 MB; refuse to park anything larger. */
const MAX_QUEUED_CHARS = 2_500_000;

export interface PendingScan {
  base64: string;
  hash: string;
  context: ScanContext;
  queued_at: number;
}

export function savePendingScan(scan: PendingScan): boolean {
  if (scan.base64.length > MAX_QUEUED_CHARS) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scan));
    return true;
  } catch {
    return false;
  }
}

export function loadPendingScan(): PendingScan | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingScan;
    if (
      typeof parsed.base64 !== "string" ||
      typeof parsed.hash !== "string" ||
      (parsed.context !== "home_cooked" &&
        parsed.context !== "restaurant" &&
        parsed.context !== "street")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingScan(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private mode; nothing to clean up.
  }
}
