/**
 * Meal slot helpers shared by the result screen and the daily log.
 * Times are read in IST, the home timezone for this app.
 */

import { IST_OFFSET_MINUTES } from "./quota";

export type MealSlot = "breakfast" | "lunch" | "snack" | "dinner";

export const MEAL_SLOTS: { value: MealSlot; label: string; emoji: string }[] = [
  { value: "breakfast", label: "Breakfast", emoji: "🌅" },
  { value: "lunch", label: "Lunch", emoji: "☀️" },
  { value: "snack", label: "Snack", emoji: "🍵" },
  { value: "dinner", label: "Dinner", emoji: "🌙" },
];

export function mealSlotLabel(slot: MealSlot): string {
  return MEAL_SLOTS.find((option) => option.value === slot)?.label ?? "Meal";
}

export function mealSlotEmoji(slot: MealSlot): string {
  return MEAL_SLOTS.find((option) => option.value === slot)?.emoji ?? "🍽️";
}

/** Hour of day in IST, 0–23. */
export function istHour(ms: number): number {
  return new Date(ms + IST_OFFSET_MINUTES * 60 * 1000).getUTCHours();
}

/** Best guess at the slot for "now", used as the default on Save. */
export function defaultSlotForNow(ms: number = Date.now()): MealSlot {
  const hour = istHour(ms);
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 19) return "snack";
  return "dinner";
}

/** "2026-10-24" → "24 Oct" */
export function formatDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
