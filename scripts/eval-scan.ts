/**
 * eval-scan — measure the vision pipeline against known calorie labels.
 *
 * Usage:
 *   GEMINI_API_KEY=... bun scripts/eval-scan.ts --dir photos --csv truth.csv
 *   bun scripts/eval-scan.ts --dir photos --csv truth.csv --mock
 *
 * truth.csv (header required):
 *   filename,true_kcal,true_dishes
 *   thali-01.jpg,880,roti|dal|paneer|rice
 *
 * `true_dishes` is optional. Separate dishes with `|` or `;` — commas are the
 * column separator. When present, the script also reports a dish-name hit rate:
 * the share of labelled dishes that appear (by name, local name or contained
 * word) in the estimate.
 *
 * Notes:
 *  - Calls the same Gemini prompt, diet filter and parser the action uses, but
 *    skips Convex, auth, quota, consent and caching so batches stay cheap and
 *    repeatable. This is the "direct analyze logic" path for offline evaluation.
 *  - Photos are read as-is. Use the same 1024 px / JPEG 0.8 compression the app
 *    applies if you want numbers that match production.
 *  - `--mock` runs the fixed mock thali through the parser; it is a pipeline
 *    smoke test, not an accuracy measurement.
 *  - Nothing is written to Convex; the only output is the table below.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { generateMealAnalysis } from "../src/convex/lib/gemini";
import { applyDietFlags } from "../src/lib/diet-filter";
import { MOCK_THALI_JSON } from "../src/lib/mock-scan";
import { parseModelOutput, type ScanItem } from "../src/lib/scan";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

const dir = arg("dir");
const csvPath = arg("csv");
const mock = process.argv.includes("--mock");
const context = (arg("context") ?? "home_cooked") as
  | "home_cooked"
  | "restaurant"
  | "street";
const diet = (arg("diet") ?? "vegetarian") as
  | "vegetarian"
  | "non_vegetarian"
  | "eggetarian"
  | "vegan"
  | "jain";

if (!dir || !csvPath) {
  console.error(
    "Usage: bun scripts/eval-scan.ts --dir <photos> --csv <truth.csv> [--mock] [--context home_cooked|restaurant|street] [--diet vegetarian|...]",
  );
  process.exit(1);
}

interface TruthRow {
  file: string;
  trueKcal: number;
  dishes: string[];
}

function parseDishes(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[|;]/)
    .map((dish) => dish.trim().toLowerCase())
    .filter(Boolean);
}

const rows: TruthRow[] = readFileSync(csvPath, "utf8")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line.length > 0 && !line.toLowerCase().startsWith("filename"))
  .map((line) => {
    const [file, truth, dishes] = line.split(",").map((cell) => cell.trim());
    return {
      file: file ?? line,
      trueKcal: Number(truth),
      dishes: parseDishes(dishes),
    };
  });

interface Scored {
  file: string;
  trueKcal: number;
  estimate: number | null;
  errorPercent: number | null;
  itemCount: number;
  expectedDishes: number;
  matchedDishes: number;
  note: string;
}

/** Case-insensitive containment in either direction, name or local name. */
function dishMatches(expected: string, item: ScanItem): boolean {
  const haystack = `${item.name} ${item.local_name ?? ""}`.toLowerCase();
  return haystack.includes(expected) || expected.includes(item.name.toLowerCase());
}

function scoreDishes(expected: string[], items: ScanItem[]) {
  const matched = expected.filter((dish) =>
    items.some((item) => dishMatches(dish, item)),
  ).length;
  return { expected: expected.length, matched };
}

async function score(): Promise<Scored[]> {
  const results: Scored[] = [];

  for (const row of rows) {
    if (!Number.isFinite(row.trueKcal) || row.trueKcal <= 0) {
      results.push({
        file: row.file,
        trueKcal: 0,
        estimate: null,
        errorPercent: null,
        itemCount: 0,
        expectedDishes: row.dishes.length,
        matchedDishes: 0,
        note: "bad CSV row",
      });
      continue;
    }

    let reply: string;
    if (mock) {
      reply = MOCK_THALI_JSON;
    } else {
      const base64 = readFileSync(join(dir, row.file)).toString("base64");
      const outcome = await generateMealAnalysis({
        apiKey: process.env.GEMINI_API_KEY,
        model: process.env.GEMINI_MODEL,
        fallbackModel: process.env.GEMINI_FALLBACK_MODEL,
        imageBase64: base64,
        context,
        dietType: diet,
      });
      if (!outcome.ok) {
        results.push({
          file: row.file,
          trueKcal: row.trueKcal,
          estimate: null,
          errorPercent: null,
          itemCount: 0,
          expectedDishes: row.dishes.length,
          matchedDishes: 0,
          note: outcome.code,
        });
        continue;
      }
      reply = outcome.text;
    }

    const parsed = parseModelOutput(reply);
    if (!parsed.ok) {
      results.push({
        file: row.file,
        trueKcal: row.trueKcal,
        estimate: null,
        errorPercent: null,
        itemCount: 0,
        expectedDishes: row.dishes.length,
        matchedDishes: 0,
        note: "unparseable",
      });
      continue;
    }

    // Same diet post-filter the action applies, so flags show up in eval runs.
    const items = applyDietFlags(parsed.result.items, diet);
    const estimate = parsed.result.total.calories;
    const dishes = scoreDishes(row.dishes, items);

    results.push({
      file: row.file,
      trueKcal: row.trueKcal,
      estimate,
      errorPercent: (Math.abs(estimate - row.trueKcal) / row.trueKcal) * 100,
      itemCount: items.length,
      expectedDishes: dishes.expected,
      matchedDishes: dishes.matched,
      note: parsed.result.needs_clarification ? "needs clarification" : "",
    });
  }

  return results;
}

const results = await score();

console.log(
  [
    "photo",
    "true kcal",
    "estimate",
    "error %",
    "items",
    "dishes hit",
    "note",
  ].join("\t"),
);
for (const row of results) {
  console.log(
    [
      row.file,
      row.trueKcal || "-",
      row.estimate ?? "-",
      row.errorPercent === null ? "-" : row.errorPercent.toFixed(1),
      row.itemCount,
      row.expectedDishes > 0
        ? `${row.matchedDishes}/${row.expectedDishes}`
        : "-",
      row.note,
    ].join("\t"),
  );
}

const scored = results.filter(
  (row): row is Scored & { errorPercent: number } => row.errorPercent !== null,
);
const mae =
  scored.length === 0
    ? null
    : scored.reduce((sum, row) => sum + row.errorPercent, 0) / scored.length;

const dishRows = results.filter((row) => row.expectedDishes > 0);
const expectedTotal = dishRows.reduce((sum, row) => sum + row.expectedDishes, 0);
const matchedTotal = dishRows.reduce((sum, row) => sum + row.matchedDishes, 0);
const hitRate = expectedTotal === 0 ? null : (matchedTotal / expectedTotal) * 100;

console.log("");
console.log(`Scored ${scored.length}/${results.length} photos.`);
console.log(
  mae === null
    ? "Mean absolute error: n/a (no successful estimates)"
    : `Mean absolute error: ${mae.toFixed(1)}%`,
);
console.log(
  hitRate === null
    ? "Dish-name hit rate: n/a (add a true_dishes column to measure it)"
    : `Dish-name hit rate: ${hitRate.toFixed(1)}% (${matchedTotal}/${expectedTotal} labelled dishes)`,
);
if (mock) {
  console.log(
    "Mock mode: results come from the fixed demo thali, not the photos.",
  );
}
