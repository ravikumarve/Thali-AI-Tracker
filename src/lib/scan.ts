/**
 * Thali AI — scan contract shared by the Convex action and the app.
 *
 * The model is treated as an untrusted source of data: everything it returns
 * is parsed with zod, coerced to numbers, clamped to sane human ranges, and
 * renamed into our own vocabulary. Text inside a photo is only ever data; the
 * prompt tells the model to ignore instructions written in the image, and
 * every string is sanitised before it reaches the UI or the database.
 *
 * No React, no Convex imports — this file runs in tests, in the browser and
 * on the server.
 */

import { z } from "zod";
import type { QuotaState } from "./quota";

/* ------------------------------------------------------------------ *
 * Context chips
 * ------------------------------------------------------------------ */

export const SCAN_CONTEXTS = ["home_cooked", "restaurant", "street"] as const;
export type ScanContext = (typeof SCAN_CONTEXTS)[number];

export const SCAN_CONTEXT_OPTIONS: {
  value: ScanContext;
  label: string;
  hint: string;
}[] = [
  {
    value: "home_cooked",
    label: "Home-cooked",
    hint: "Standard tadka and a little oil",
  },
  {
    value: "restaurant",
    label: "Restaurant",
    hint: "More ghee, cream and oil",
  },
  {
    value: "street",
    label: "Street food",
    hint: "Fried, saucy, generous portions",
  },
];

export const SCAN_CONTEXT_LABELS: Record<ScanContext, string> = {
  home_cooked: "Home-cooked",
  restaurant: "Restaurant",
  street: "Street food",
};

/* ------------------------------------------------------------------ *
 * Portion units (mirrors convex/schema.ts portionUnitValidator)
 * ------------------------------------------------------------------ */

export const PORTION_UNITS = [
  "katori",
  "roti",
  "ladle",
  "plate",
  "glass",
  "piece",
  "bowl",
  "cup",
  "tbsp",
  "tsp",
  "gram",
  "ml",
  "serving",
] as const;
export type PortionUnit = (typeof PORTION_UNITS)[number];

/** Units that read naturally as "1 katori", "2 roti". */
export const PORTION_UNIT_LABELS: Record<PortionUnit, string> = {
  katori: "katori",
  roti: "roti",
  ladle: "ladle",
  plate: "plate",
  glass: "glass",
  piece: "piece",
  bowl: "bowl",
  cup: "cup",
  tbsp: "tbsp",
  tsp: "tsp",
  gram: "g",
  ml: "ml",
  serving: "serving",
};

export function isPortionUnit(value: unknown): value is PortionUnit {
  return (
    typeof value === "string" &&
    (PORTION_UNITS as readonly string[]).includes(value)
  );
}

/**
 * Models say "chapati", "bowl" or "grams"; fold those into our units so a
 * portion always renders with an Indian measure.
 */
export function normalizePortionUnit(value: unknown): PortionUnit {
  if (typeof value !== "string") return "katori";
  const raw = value.toLowerCase().trim();
  const directAliases: Record<string, PortionUnit> = {
    katori: "katori",
    bowl: "bowl",
    "small bowl": "katori",
    roti: "roti",
    chapati: "roti",
    phulka: "roti",
    paratha: "piece",
    ladle: "ladle",
    "serving spoon": "ladle",
    plate: "plate",
    thali: "plate",
    glass: "glass",
    cup: "cup",
    piece: "piece",
    pc: "piece",
    tbsp: "tbsp",
    "table spoon": "tbsp",
    tsp: "tsp",
    "tea spoon": "tsp",
    gram: "gram",
    grams: "gram",
    g: "gram",
    ml: "ml",
    serving: "serving",
  };
  if (directAliases[raw]) return directAliases[raw];
  if (isPortionUnit(raw)) return raw;
  if (raw.includes("bowl") || raw.includes("katori")) return "katori";
  if (raw.includes("gram")) return "gram";
  if (raw.includes("slice") || raw.includes("piece")) return "piece";
  return "katori";
}

/* ------------------------------------------------------------------ *
 * Clamping — the numbers a photo can plausibly produce
 * ------------------------------------------------------------------ */

export const SCAN_LIMITS = {
  maxItems: 20,
  caloriesPerItem: { min: 5, max: 2000 },
  gramsPerItem: { min: 1, max: 2000 },
  gramsWarnAbove: 900,
  macroGrams: { min: 0, max: 500 },
  fiberGrams: { min: 0, max: 150 },
  portionValue: { min: 0.25, max: 20 },
  confidence: { min: 0, max: 1 },
  /** Flag an estimate that is more than this far from the reference value. */
  referenceTolerance: 0.35,
} as const;

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Collapses whitespace, drops control characters and caps the length. */
export function sanitizeText(value: unknown, maxLength = 80): string {
  if (typeof value !== "string") return "";
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/* ------------------------------------------------------------------ *
 * Result shapes
 * ------------------------------------------------------------------ */

export interface ScanMacros {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export interface ScanItem extends ScanMacros {
  name: string;
  local_name: string | null;
  portion_value: number;
  portion_unit: PortionUnit;
  grams: number;
  confidence: number;
  /** True when the estimate sits >35% away from a matched reference dish. */
  flagged: boolean;
  reference_note: string | null;
  /**
   * Word that tripped the diet post-filter ("chicken", "egg", "paneer"), or
   * null. Cached results from before this field existed may omit it.
   */
  diet_flag?: string | null;
}

export interface ScanResult {
  items: ScanItem[];
  total: ScanMacros;
  notes: string | null;
  needs_clarification: boolean;
  clarification_reason: string | null;
}

export const EMPTY_TOTALS: ScanMacros = {
  calories: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  fiber_g: 0,
};

export function sumMacros(items: ScanItem[]): ScanMacros {
  const totals = items.reduce<ScanMacros>(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein_g: acc.protein_g + item.protein_g,
      carbs_g: acc.carbs_g + item.carbs_g,
      fat_g: acc.fat_g + item.fat_g,
      fiber_g: acc.fiber_g + item.fiber_g,
    }),
    { ...EMPTY_TOTALS },
  );
  return {
    calories: Math.round(totals.calories),
    protein_g: Math.round(totals.protein_g),
    carbs_g: Math.round(totals.carbs_g),
    fat_g: Math.round(totals.fat_g),
    fiber_g: Math.round(totals.fiber_g),
  };
}

/* ------------------------------------------------------------------ *
 * zod parsing of model output
 * ------------------------------------------------------------------ */

const coerceNumber = (fallback: number) =>
  z.preprocess((value) => {
    if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value.replace(/[^0-9.\-]/g, ""));
      return Number.isFinite(parsed) ? parsed : fallback;
    }
    return fallback;
  }, z.number());

const rawItemSchema = z.object({
  name: z.string(),
  local_name: z.string().nullish(),
  portion_value: coerceNumber(1),
  portion_unit: z.unknown().optional(),
  grams: coerceNumber(100),
  calories: coerceNumber(0),
  protein_g: coerceNumber(0),
  carbs_g: coerceNumber(0),
  fat_g: coerceNumber(0),
  fiber_g: coerceNumber(0),
  confidence: coerceNumber(0.6),
});

const rawResponseSchema = z.object({
  items: z.array(z.unknown()).nullish(),
  total: z.unknown().optional(),
  notes: z.string().nullish(),
  needs_clarification: z.unknown().optional(),
  clarification_reason: z.string().nullish(),
});

export type ScanParseResult =
  | { ok: true; result: ScanResult }
  | { ok: false; code: "MALFORMED"; message: string };

/** Turns one model item into a clamped, human-safe ScanItem. */
export function clampItem(raw: unknown): ScanItem | null {
  const parsed = rawItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const item = parsed.data;
  const name = sanitizeText(item.name, 64);
  if (name.length < 2) return null;

  const grams = round1(
    clampNumber(
      item.grams,
      SCAN_LIMITS.gramsPerItem.min,
      SCAN_LIMITS.gramsPerItem.max,
    ),
  );
  const portionValue = round1(
    clampNumber(
      item.portion_value,
      SCAN_LIMITS.portionValue.min,
      SCAN_LIMITS.portionValue.max,
    ),
  );

  return {
    name,
    local_name: sanitizeText(item.local_name, 64) || null,
    portion_value: portionValue,
    portion_unit: normalizePortionUnit(item.portion_unit),
    grams,
    calories: Math.round(
      clampNumber(
        item.calories,
        SCAN_LIMITS.caloriesPerItem.min,
        SCAN_LIMITS.caloriesPerItem.max,
      ),
    ),
    protein_g: round1(
      clampNumber(item.protein_g, SCAN_LIMITS.macroGrams.min, SCAN_LIMITS.macroGrams.max),
    ),
    carbs_g: round1(
      clampNumber(item.carbs_g, SCAN_LIMITS.macroGrams.min, SCAN_LIMITS.macroGrams.max),
    ),
    fat_g: round1(
      clampNumber(item.fat_g, SCAN_LIMITS.macroGrams.min, SCAN_LIMITS.macroGrams.max),
    ),
    fiber_g: round1(
      clampNumber(item.fiber_g, SCAN_LIMITS.fiberGrams.min, SCAN_LIMITS.fiberGrams.max),
    ),
    confidence: round1(
      clampNumber(
        item.confidence,
        SCAN_LIMITS.confidence.min,
        SCAN_LIMITS.confidence.max,
      ),
    ),
    flagged: false,
    reference_note: null,
    diet_flag: null,
  };
}

/** Pulls the first JSON object out of a model reply, fences and prose included. */
export function extractJsonObject(raw: string): string | null {
  const cleaned = raw
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return cleaned.slice(start, end + 1);
}

/**
 * Parses one Gemini reply. Malformed JSON is a retry-able failure, never a
 * crash: the caller retries once and then shows a friendly message.
 */
export function parseModelOutput(raw: string): ScanParseResult {
  const json = extractJsonObject(raw);
  if (!json) {
    return {
      ok: false,
      code: "MALFORMED",
      message: "The estimate came back unreadable. Please try again.",
    };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(json);
  } catch {
    return {
      ok: false,
      code: "MALFORMED",
      message: "The estimate came back unreadable. Please try again.",
    };
  }

  const envelope = rawResponseSchema.safeParse(decoded);
  if (!envelope.success) {
    return {
      ok: false,
      code: "MALFORMED",
      message: "The estimate came back in an unexpected shape. Please try again.",
    };
  }

  // A reply with no `items` key at all is a broken response, while an empty
  // array with needs_clarification is the model legitimately asking to retake.
  if (!Array.isArray(envelope.data.items)) {
    return {
      ok: false,
      code: "MALFORMED",
      message: "The estimate came back in an unexpected shape. Please try again.",
    };
  }

  const needsClarification =
    envelope.data.needs_clarification === true ||
    envelope.data.needs_clarification === "true";

  const items = envelope.data.items
    .map((item) => clampItem(item))
    .filter((item): item is ScanItem => item !== null)
    .slice(0, SCAN_LIMITS.maxItems);

  if (needsClarification || items.length === 0) {
    return {
      ok: true,
      result: {
        items: [],
        total: { ...EMPTY_TOTALS },
        notes: sanitizeText(envelope.data.notes, 240) || null,
        needs_clarification: true,
        clarification_reason:
          sanitizeText(envelope.data.clarification_reason, 160) ||
          "We could not read a meal clearly. Try a brighter, closer photo of the plate.",
      },
    };
  }

  return {
    ok: true,
    result: {
      items,
      total: sumMacros(items),
      notes: sanitizeText(envelope.data.notes, 240) || null,
      needs_clarification: false,
      clarification_reason: null,
    },
  };
}

/* ------------------------------------------------------------------ *
 * Confidence labels
 * ------------------------------------------------------------------ */

export type ConfidenceLabel = "High" | "Medium" | "Check";

/** "Check" wins whenever a reference check moved the estimate. */
export function confidenceLabel(item: {
  confidence: number;
  flagged: boolean;
}): ConfidenceLabel {
  if (item.flagged) return "Check";
  if (item.confidence >= 0.8) return "High";
  if (item.confidence >= 0.55) return "Medium";
  return "Check";
}

/* ------------------------------------------------------------------ *
 * Cost accounting lives in ./scan-cost.ts: it reads the real token counts and
 * the env-configured prices (PRICE_IN_PER_M / PRICE_OUT_PER_M) instead of
 * hardcoding a model's list price here.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * `analyze-meal` action contract (Convex action → app)
 * ------------------------------------------------------------------ */

export type ScanErrorCode =
  | "BAD_REQUEST"
  | "IMAGE_TOO_LARGE"
  | "MALFORMED"
  | "MISSING_KEY"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "UPSTREAM"
  /** The model ran out of output tokens even after a larger retry. */
  | "TRUNCATED"
  /** The deployment-wide daily AI budget is spent. */
  | "BUDGET_REACHED";

export type AnalyzeOutcome =
  | {
      status: "ok";
      result: ScanResult;
      cached: boolean;
      quota: QuotaState;
      image_id: string | null;
      model: string | null;
    }
  | {
      status: "needs_clarification";
      reason: string;
      quota: QuotaState;
    }
  | {
      status: "quota_exceeded";
      quota: QuotaState;
      message: string;
    }
  /** Guest account: AI scans need an email (see GUEST_SCAN_MESSAGE). */
  | {
      status: "account_required";
      message: string;
      /** Where to send the user to add an email, e.g. "/auth?returnTo=…". */
      upgrade_href: string;
    }
  | {
      status: "budget_reached";
      message: string;
      /** Epoch ms of the IST midnight reset. */
      resets_at: number;
    }
  /** DPDP: no photo leaves the device until consent is recorded. */
  | {
      status: "consent_required";
      message: string;
    }
  | {
      status: "error";
      code: ScanErrorCode;
      message: string;
      retryable: boolean;
    };

/** Formats a portion the way it is spoken: "1.5 katori", "2 roti". */
export function formatPortion(portionValue: number, unit: PortionUnit): string {
  const rounded = Math.round(portionValue * 10) / 10;
  const label = PORTION_UNIT_LABELS[unit];
  if (unit === "gram") return `${Math.round(rounded)} g`;
  if (unit === "ml") return `${Math.round(rounded)} ml`;
  return `${rounded} ${label}`;
}
