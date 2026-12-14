import { v } from "convex/values";
import { action, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { getOptionalUserId } from "./lib/access";
import {
  generateMealAnalysis,
  resolveModels,
  type GeminiFailureCode,
} from "./lib/gemini";
import { MOCK_THALI_JSON } from "../lib/mock-scan";
import { applyReferenceChecks } from "../lib/reference-check";
import { applyDietFlags } from "../lib/diet-filter";
import { CONSENT_VERSION } from "../lib/consent";
import {
  GUEST_SCAN_MESSAGE,
  canScan,
  isRateLimited,
  istDateKey,
  nextIstMidnight,
  quotaState,
  scanCacheKey,
  type QuotaState,
} from "../lib/quota";
import {
  computeScanCostUsd,
  estimateCostFromText,
  globalBudgetState,
  resolveGlobalDailyCap,
  resolveTokenPrices,
} from "../lib/scan-cost";
import {
  parseModelOutput,
  sumMacros,
  type AnalyzeOutcome,
  type ScanContext,
  type ScanErrorCode,
  type ScanResult,
} from "../lib/scan";

/**
 * analyze-meal — the only place a meal photo is read.
 *
 * The photo arrives as base64 from the app, is analysed in memory (or by
 * Gemini), and is never persisted unless the user opted into photo retention.
 * Quota, cache and cost logs all live server-side; nothing here trusts a
 * client-supplied user id (there is no such argument).
 */

const MAX_BASE64_CHARS = 8_000_000; // ~6 MB of JPEG
const HASH_PATTERN = /^[a-f0-9]{64}$/i;

function readCachedResult(raw: string): ScanResult | null {
  try {
    const data = JSON.parse(raw) as ScanResult;
    if (!data || !Array.isArray(data.items) || !data.total) return null;
    return data;
  } catch {
    return null;
  }
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Gemini's empty-reply failure folds into the app's malformed-response code. */
function toScanErrorCode(code: GeminiFailureCode): ScanErrorCode {
  return code === "EMPTY_RESPONSE" ? "MALFORMED" : code;
}

function isMockMode(): boolean {
  const flag = (process.env.MOCK_AI ?? "").trim().toLowerCase();
  return flag === "true" || flag === "1" || flag === "yes";
}

export const analyze = action({
  args: {
    image_base64: v.string(),
    image_hash: v.string(),
    context: v.union(
      v.literal("home_cooked"),
      v.literal("restaurant"),
      v.literal("street"),
    ),
    mime_type: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<AnalyzeOutcome> => {
    if (!HASH_PATTERN.test(args.image_hash)) {
      return {
        status: "error",
        code: "BAD_REQUEST",
        message: "That photo could not be checked. Please take it again.",
        retryable: false,
      };
    }
    if (args.image_base64.length < 100) {
      return {
        status: "error",
        code: "BAD_REQUEST",
        message: "That photo looks empty. Please take it again.",
        retryable: false,
      };
    }
    if (args.image_base64.length > MAX_BASE64_CHARS) {
      return {
        status: "error",
        code: "IMAGE_TOO_LARGE",
        message: "That photo is too large. Please retake it in the app.",
        retryable: false,
      };
    }

    // Session user, never a client-supplied id.
    const userId = await ctx.runQuery(internal.scanData.currentUserId, {});
    const setup = await ctx.runQuery(internal.scanData.setupFor, { userId });
    const now = Date.now();

    // Guests keep everything except AI: anonymous accounts are free to mint, so
    // they would otherwise multiply model spend without limit.
    if (setup.isGuest) {
      return {
        status: "account_required",
        message: GUEST_SCAN_MESSAGE,
        upgrade_href: "/auth?returnTo=%2Fscan&upgrade=1",
      };
    }

    // India DPDP: nothing is uploaded for analysis until consent is recorded
    // for the current terms (v2 names Google Gemini as the AI processor).
    if (!setup.hasConsent || setup.consentVersion !== CONSENT_VERSION) {
      return {
        status: "consent_required",
        message:
          "Before your first scan, please agree to how meal photos are processed: they are sent to Google Gemini for analysis and deleted straight after, unless you turn on photo retention in Settings.",
      };
    }

    const quota = await ctx.runQuery(internal.scanData.quotaFor, {
      userId,
      now,
    });

    const mock = isMockMode();
    const dietType = setup.dietType;
    const cacheKey = scanCacheKey(args.image_hash, dietType, args.context);

    // Mock mode skips cache reads so demo results never mask real scans.
    if (!mock) {
      const cachedJson = await ctx.runQuery(internal.scanData.cachedResult, {
        cacheKey,
      });

      // Cached photos are free: no quota, no cost, no new usage row.
      if (cachedJson) {
        const cached = readCachedResult(cachedJson);
        if (cached) {
          return {
            status: "ok",
            result: cached,
            cached: true,
            quota,
            image_id: null,
            model: "cache",
          };
        }
      }
    }

    if (!mock && !canScan(quota)) {
      return {
        status: "quota_exceeded",
        quota,
        message:
          "You have used today's three free AI scans. They reset at midnight IST — manual logging stays free.",
      };
    }

    // Deployment-wide ceiling (GLOBAL_DAILY_SCAN_CAP) on top of the per-user
    // quota: one bad day cannot turn into an unbounded model bill.
    const dateKey = istDateKey(now);
    const globalCap = resolveGlobalDailyCap(process.env.GLOBAL_DAILY_SCAN_CAP);
    const globalUsed = await ctx.runQuery(internal.scanData.globalScansToday, {
      dateKey,
      limit: globalCap + 1,
    });
    const budget = globalBudgetState({
      used: globalUsed,
      cap: globalCap,
      dateKey,
    });
    if (budget.exhausted) {
      return {
        status: "budget_reached",
        message:
          "Photo scans are paused for today — we have hit our daily limit for the whole app. Manual logging still works, and scans come back at midnight IST.",
        resets_at: nextIstMidnight(now),
      };
    }

    // Abuse guard on top of the daily quota (applies to Pro too).
    const recentScans = await ctx.runQuery(internal.scanData.recentScanTimes, {
      userId,
      since: now - 60 * 60 * 1000,
    });
    if (isRateLimited(recentScans, now)) {
      return {
        status: "error",
        code: "RATE_LIMITED",
        message:
          "That is a lot of scans in one hour. Please try again in a few minutes.",
        retryable: true,
      };
    }

    const mimeType = args.mime_type === "image/png" ? "image/png" : "image/jpeg";
    const models = resolveModels({
      GEMINI_MODEL: process.env.GEMINI_MODEL,
      GEMINI_FALLBACK_MODEL: process.env.GEMINI_FALLBACK_MODEL,
    });
    const primaryModel = mock ? "mock-thali" : models.primary;

    let rawText: string;
    let latencyMs = 0;
    let promptTokens: number | null = null;
    let outputTokens: number | null = null;
    /** Model that actually served the reply (or last tried on failure). */
    let servedModel = primaryModel;
    let usedFallback = false;

    if (mock) {
      rawText = MOCK_THALI_JSON;
    } else {
      const upstream = await generateMealAnalysis({
        apiKey: process.env.GEMINI_API_KEY,
        model: models.primary,
        fallbackModel: models.fallback,
        imageBase64: args.image_base64,
        mimeType,
        context: args.context as ScanContext,
        dietType,
      });

      if (!upstream.ok) {
        await ctx.runMutation(internal.scanData.recordScan, {
          userId,
          status: "failed",
          imageHash: args.image_hash,
          model: upstream.model ?? primaryModel,
          latencyMs: 0,
        });
        return {
          status: "error",
          code: toScanErrorCode(upstream.code),
          message: upstream.message,
          retryable: upstream.retryable,
        };
      }

      rawText = upstream.text;
      latencyMs = upstream.latencyMs;
      promptTokens = upstream.promptTokens;
      outputTokens = upstream.outputTokens;
      servedModel = upstream.model;
      usedFallback = upstream.usedFallback;
    }

    let parsed = parseModelOutput(rawText);

    // One internal retry when the model returns unreadable JSON.
    if (!parsed.ok && !mock) {
      const retry = await generateMealAnalysis({
        apiKey: process.env.GEMINI_API_KEY,
        model: servedModel,
        fallbackModel: models.fallback,
        imageBase64: args.image_base64,
        mimeType,
        context: args.context as ScanContext,
        dietType,
      });
      if (retry.ok) {
        parsed = parseModelOutput(retry.text);
        latencyMs += retry.latencyMs;
        promptTokens = retry.promptTokens;
        outputTokens = retry.outputTokens;
        servedModel = retry.model;
        usedFallback = usedFallback || retry.usedFallback;
      }
    }

    if (!parsed.ok) {
      await ctx.runMutation(internal.scanData.recordScan, {
        userId,
        status: "failed",
        imageHash: args.image_hash,
        model: servedModel,
        usedFallback,
        latencyMs,
      });
      return {
        status: "error",
        code: "MALFORMED",
        message: parsed.message,
        retryable: true,
      };
    }

    // Not food / too blurry: rejected, never charged against the free limit.
    if (parsed.result.needs_clarification) {
      await ctx.runMutation(internal.scanData.recordScan, {
        userId,
        status: "rejected",
        imageHash: args.image_hash,
        model: servedModel,
        usedFallback,
        latencyMs,
      });
      return {
        status: "needs_clarification",
        reason:
          parsed.result.clarification_reason ??
          "We could not read a meal clearly. Try again with the whole plate in frame.",
        quota,
      };
    }

    // Reference checks against food_reference (Phase 4's hand-written, rounded
    // catalogue — not dataset extracts; with no rows, nothing is flagged).
    const foods = await ctx.runQuery(internal.scanData.referenceFoods, {});
    const checked = applyReferenceChecks(parsed.result.items, foods);
    // Diet post-filter: the prompt asks nicely, this checks the reply. Flagged
    // items stay on the plate until the user keeps or removes them.
    const items = applyDietFlags(checked, dietType);
    const result: ScanResult = {
      ...parsed.result,
      items,
      total: sumMacros(items),
    };

    const prices = resolveTokenPrices({
      PRICE_IN_PER_M: process.env.PRICE_IN_PER_M,
      PRICE_OUT_PER_M: process.env.PRICE_OUT_PER_M,
    });
    if (!mock) {
      await ctx.runMutation(internal.scanData.recordScan, {
        userId,
        status: "success",
        imageHash: args.image_hash,
        model: servedModel,
        usedFallback,
        promptTokens: promptTokens ?? undefined,
        outputTokens: outputTokens ?? undefined,
        costUsd:
          computeScanCostUsd({ promptTokens, outputTokens, prices }) ??
          estimateCostFromText({
            inputChars: args.image_base64.length,
            outputChars: rawText.length,
            prices,
          }),
        latencyMs,
      });

      await ctx.runMutation(internal.scanData.cacheResult, {
        imageHash: args.image_hash,
        cacheKey,
        resultJson: JSON.stringify(result),
      });
    }

    // DPDP: keep the photo only when the user explicitly opted in.
    let imageId: string | null = null;
    if (setup.storeMealImages) {
      try {
        const bytes = base64ToBytes(args.image_base64);
        const buffer = new ArrayBuffer(bytes.length);
        new Uint8Array(buffer).set(bytes);
        imageId = await ctx.storage.store(
          new Blob([buffer], { type: mimeType }),
        );
      } catch {
        imageId = null;
      }
    }

    return {
      status: "ok",
      result,
      cached: false,
      quota: mock
        ? quota
        : quotaState({
            used: quota.used + 1,
            isPro: quota.isPro,
            now: Date.now(),
          }),
      image_id: imageId,
      model: servedModel,
    };
  },
});

/** Today's free-scan counter for the scan screen. Null when signed out. */
export const quota = query({
  args: {},
  handler: async (ctx): Promise<QuotaState | null> => {
    const userId = await getOptionalUserId(ctx);
    if (userId === null) return null;
    return await ctx.runQuery(internal.scanData.quotaFor, {
      userId,
      now: Date.now(),
    });
  },
});
