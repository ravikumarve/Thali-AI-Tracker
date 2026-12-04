/**
 * food_reference CSV validator — companion to the Phase 4 seed.
 *
 * The catalogue that ships with the app lives in `src/lib/food-seed.ts` and is
 * written to Convex by the `foods:seed` internal mutation (see README). This
 * script is the outside data path: it validates a CSV and refuses every row
 * that has no citable `source`, so an import can never quietly invent values.
 *
 * It validates only; print the summary, check the sources, then add the rows
 * to the seed (or extend the ingest mutation) before running `foods:seed`.
 *
 * Usage:
 *   bun scripts/import-reference.ts path/to/reference.csv
 *   bun scripts/import-reference.ts path/to/reference.csv --json
 *
 * CSV header (comma separated, one row per dish):
 *   name,local_name,aliases,slug,category,dish_class,jain_friendly,
 *   portion_value,portion_unit,portion_grams,
 *   per_100g_calories,per_100g_protein_g,per_100g_carbs_g,
 *   per_100g_fat_g,per_100g_fiber_g,kcal_min,kcal_max,source
 *
 * `aliases` is pipe-separated: "Dal|Daal|Dal fry".
 * `source` is mandatory and is stored with the row so the app can cite it.
 */

import { readFileSync } from "node:fs";

const PORTION_UNITS = new Set([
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
]);

const DISH_CLASSES = new Set([
  "vegan",
  "vegetarian",
  "eggetarian",
  "non_vegetarian",
]);

const REQUIRED = [
  "name",
  "slug",
  "category",
  "dish_class",
  "portion_value",
  "portion_unit",
  "portion_grams",
  "per_100g_calories",
  "per_100g_protein_g",
  "per_100g_carbs_g",
  "per_100g_fat_g",
  "per_100g_fiber_g",
  "source",
] as const;

interface Row {
  [key: string]: string;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function parseCsv(text: string): Row[] {
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0 && !line.trim().startsWith("#"));
  if (lines.length === 0) return [];
  const header = parseCsvLine(lines[0]).map((cell) => cell.toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row: Row = {};
    header.forEach((key, index) => {
      row[key] = cells[index] ?? "";
    });
    return row;
  });
}

function validateRow(row: Row, lineNumber: number): string[] {
  const problems: string[] = [];
  for (const field of REQUIRED) {
    if (!row[field]) problems.push(`missing ${field}`);
  }
  if (row.portion_unit && !PORTION_UNITS.has(row.portion_unit)) {
    problems.push(`unknown portion_unit "${row.portion_unit}"`);
  }
  if (row.dish_class && !DISH_CLASSES.has(row.dish_class)) {
    problems.push(`unknown dish_class "${row.dish_class}"`);
  }
  const numbers = [
    "portion_value",
    "portion_grams",
    "per_100g_calories",
    "per_100g_protein_g",
    "per_100g_carbs_g",
    "per_100g_fat_g",
    "per_100g_fiber_g",
  ];
  for (const field of numbers) {
    if (row[field] && !Number.isFinite(Number(row[field]))) {
      problems.push(`${field} is not a number`);
    }
  }
  if (row.source && !/^[a-z0-9][a-z0-9 .:/()-]{3,}$/i.test(row.source)) {
    problems.push("source is too short to cite");
  }
  if (row.kcal_min && row.kcal_max) {
    const min = Number(row.kcal_min);
    const max = Number(row.kcal_max);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      problems.push("kcal_min must be a number ≤ kcal_max");
    }
  }
  return problems.map((problem) => `line ${lineNumber}: ${problem}`);
}

function main() {
  const csvPath = process.argv[2];
  const asJson = process.argv.includes("--json");
  if (!csvPath) {
    console.error(
      "Usage: bun scripts/import-reference.ts <file.csv> [--json]\n" +
        "Every row needs a `source` you can cite before it can be imported.",
    );
    process.exit(1);
  }

  const rows = parseCsv(readFileSync(csvPath, "utf8"));
  const problems: string[] = [];
  rows.forEach((row, index) => {
    problems.push(...validateRow(row, index + 2));
  });

  if (problems.length > 0) {
    console.error(`✖ ${problems.length} problem(s) found:`);
    for (const problem of problems.slice(0, 40)) console.error(`  ${problem}`);
    console.error("\nNothing was imported. Fix the CSV and run again.");
    process.exit(1);
  }

  const summary = {
    rows: rows.length,
    sources: [...new Set(rows.map((row) => row.source))],
    would_import: rows.map((row) => ({
      name: row.name,
      slug: row.slug,
      category: row.category,
      diet: row.dish_class,
      per_100g: {
        calories: Number(row.per_100g_calories),
        protein_g: Number(row.per_100g_protein_g),
        carbs_g: Number(row.per_100g_carbs_g),
        fat_g: Number(row.per_100g_fat_g),
        fiber_g: Number(row.per_100g_fiber_g),
      },
      default_portion: {
        value: Number(row.portion_value),
        unit: row.portion_unit,
        grams: Number(row.portion_grams),
      },
      source: row.source,
    })),
  };

  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `✔ ${summary.rows} row(s) validated across ${summary.sources.length} source(s).`,
    );
    console.log("  Every row carries a citable source.");

    const bySource = new Map<string, number>();
    for (const row of rows) {
      bySource.set(row.source, (bySource.get(row.source) ?? 0) + 1);
    }
    for (const [source, count] of bySource) {
      console.log(`  · ${source} — ${count} dish(es)`);
    }
  }

  console.log(
    "\nValidated only — nothing was written. Every row needs a citable source." +
      "\nThe shipped catalogue lives in src/lib/food-seed.ts and is imported with:" +
      "\n  bunx convex run foods:seed",
  );
}

main();
