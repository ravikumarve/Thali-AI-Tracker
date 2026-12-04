/**
 * Unit display and conversion.
 *
 * Everything is stored in metric (kg, cm). The imperial switch only changes
 * what is shown and what is typed, never what is saved: the metric value is the
 * source of truth, so switching metric → imperial → metric returns the same
 * number instead of reinterpreting a rounded string.
 */

import { cmToFeetInches, feetInchesToCm, kgToLb, lbToKg } from "./onboarding";

export type UnitSystem = "metric" | "imperial";

/** New accounts start in metric; the saved preference overrides it. */
export const DEFAULT_UNIT_SYSTEM: UnitSystem = "metric";

export function isUnitSystem(value: unknown): value is UnitSystem {
  return value === "metric" || value === "imperial";
}

export function weightUnitLabel(unit: UnitSystem): "kg" | "lb" {
  return unit === "metric" ? "kg" : "lb";
}

export function heightUnitLabel(unit: UnitSystem): "cm" | "ft" {
  return unit === "metric" ? "cm" : "ft";
}

/** 74.8 kg → 164.9 (lb). No rounding beyond floating point noise. */
export function toDisplayWeight(kg: number, unit: UnitSystem): number {
  return unit === "metric" ? kg : kgToLb(kg);
}

/** 164.9 lb → 74.8 (kg). The inverse of toDisplayWeight. */
export function fromDisplayWeight(value: number, unit: UnitSystem): number {
  return unit === "metric" ? value : lbToKg(value);
}

/** One decimal place, enough for a form field and stable on round trips. */
export function roundForInput(value: number): number {
  if (!Number.isFinite(value)) return value;
  return Math.round(value * 10) / 10;
}

/** A stored kg value as the string a form field should show. */
export function weightInputValue(kg: number, unit: UnitSystem): string {
  return String(roundForInput(toDisplayWeight(kg, unit)));
}

/** "68 kg" / "150 lb" — 68 stays 68, 150.04 becomes 150. */
export function formatWeight(kg: number, unit: UnitSystem): string {
  const value = toDisplayWeight(kg, unit);
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : roundForInput(value);
  return `${rounded} ${weightUnitLabel(unit)}`;
}

/** "165 cm" / "5 ft 5.5 in". */
export function formatHeight(cm: number, unit: UnitSystem): string {
  if (unit === "metric") return `${roundForInput(cm)} cm`;
  const { feet, inches } = cmToFeetInches(cm);
  return `${feet} ft ${roundForInput(inches)} in`;
}

export function heightParts(cm: number): { feet: number; inches: number } {
  return cmToFeetInches(cm);
}

export function heightPartsToCm(feet: number, inches: number): number {
  return feetInchesToCm(feet, inches);
}

/**
 * Metric value for whatever the user typed in the active unit. Returns NaN for
 * empty or non-numeric input so callers can keep the field in an "incomplete"
 * state instead of silently writing a zero.
 */
export function typedWeightToKg(raw: string, unit: UnitSystem): number {
  if (raw.trim() === "") return Number.NaN;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return Number.NaN;
  return fromDisplayWeight(parsed, unit);
}
