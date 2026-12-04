/**
 * Thali AI — AI spend controls.
 *
 * Two different budgets live here:
 *
 *  1. The per-user free quota (three successful scans a day) is in quota.ts.
 *  2. A global daily ceiling for the whole deployment, so a bad day in the app
 *     store cannot turn into an unbounded Google bill. The ceiling is read from
 *     `GLOBAL_DAILY_SCAN_CAP`; when it is reached scanning pauses with a friendly
 *     message while manual logging keeps working.
 *
 * Cost is computed from the tokens Google actually reports, priced with
 * `PRICE_IN_PER_M` / `PRICE_OUT_PER_M`. The constants below are only fallbacks
 * for deployments that have not set the prices yet — never the source of truth.
 */

/** Fallback USD price per 1M prompt tokens. Override with PRICE_IN_PER_M. */
export const DEFAULT_PRICE_IN_PER_M = 0.3;
/** Fallback USD price per 1M output tokens. Override with PRICE_OUT_PER_M. */
export const DEFAULT_PRICE_OUT_PER_M = 2.5;

/** Default global ceiling when GLOBAL_DAILY_SCAN_CAP is unset. */
export const DEFAULT_GLOBAL_DAILY_SCAN_CAP = 200;

export interface TokenPrices {
  /** USD per 1,000,000 prompt tokens. */
  inputPerMillion: number;
  /** USD per 1,000,000 output tokens. */
  outputPerMillion: number;
}

function parsePositiveNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === "") return null;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

/** Per-million prices from env, falling back per value. */
export function resolveTokenPrices(env: {
  PRICE_IN_PER_M?: string;
  PRICE_OUT_PER_M?: string;
}): TokenPrices {
  return {
    inputPerMillion:
      parsePositiveNumber(env.PRICE_IN_PER_M) ?? DEFAULT_PRICE_IN_PER_M,
    outputPerMillion:
      parsePositiveNumber(env.PRICE_OUT_PER_M) ?? DEFAULT_PRICE_OUT_PER_M,
  };
}

/**
 * Global daily scan ceiling. `0` disables AI scanning entirely, which is a
 * legitimate way to switch the feature off in an emergency.
 */
export function resolveGlobalDailyCap(raw: string | undefined): number {
  const parsed = parsePositiveNumber(raw);
  if (parsed === null) return DEFAULT_GLOBAL_DAILY_SCAN_CAP;
  return Math.floor(parsed);
}

export interface GlobalBudgetState {
  /** Model calls made today across every account. */
  used: number;
  cap: number;
  remaining: number;
  exhausted: boolean;
  date_key: string;
}

export function globalBudgetState({
  used,
  cap,
  dateKey,
}: {
  used: number;
  cap: number;
  dateKey: string;
}): GlobalBudgetState {
  const safeUsed = Number.isFinite(used) ? Math.max(0, Math.round(used)) : 0;
  const safeCap = Number.isFinite(cap) ? Math.max(0, Math.floor(cap)) : 0;
  const remaining = Math.max(safeCap - safeUsed, 0);
  return {
    used: safeUsed,
    cap: safeCap,
    remaining,
    exhausted: remaining <= 0,
    date_key: dateKey,
  };
}

/** Cost of one scan in USD, or null when the provider reported no tokens. */
export function computeScanCostUsd({
  promptTokens,
  outputTokens,
  prices,
}: {
  promptTokens: number | null | undefined;
  outputTokens: number | null | undefined;
  prices: TokenPrices;
}): number | null {
  if (promptTokens == null || outputTokens == null) return null;
  if (!Number.isFinite(promptTokens) || !Number.isFinite(outputTokens)) return null;
  const usd =
    (Math.max(0, promptTokens) / 1_000_000) * prices.inputPerMillion +
    (Math.max(0, outputTokens) / 1_000_000) * prices.outputPerMillion;
  return roundUsd(usd);
}

/** Rough fallback when the provider reports no usage metadata (~4 chars/token). */
export function estimateCostFromText({
  inputChars,
  outputChars,
  prices,
}: {
  inputChars: number;
  outputChars: number;
  prices: TokenPrices;
}): number {
  return (
    computeScanCostUsd({
      promptTokens: Math.ceil(Math.max(0, inputChars) / 4),
      outputTokens: Math.ceil(Math.max(0, outputChars) / 4),
      prices,
    }) ?? 0
  );
}

export function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/** `$0.0021` — for the admin table only, never for user-facing copy. */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0.0000";
  if (value > 0 && value < 0.0001) return "<$0.0001";
  return `$${value.toFixed(4)}`;
}
