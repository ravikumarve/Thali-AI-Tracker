import { useId } from "react";

import { cn } from "@/lib/utils";

/** Claymorphic thali mark: a soft plate pressed into a warm tile. */
export function BrandMark({ className }: { className?: string }) {
  const gradientId = useId();

  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-10 shrink-0", className)}
      role="img"
      aria-label="Thali AI"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="oklch(0.79 0.14 58)" />
          <stop offset="100%" stopColor="oklch(0.63 0.16 38)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="21" fill={`url(#${gradientId})`} />
      <circle
        cx="32"
        cy="33"
        r="16.5"
        fill="none"
        stroke="oklch(0.99 0.01 85 / 0.9)"
        strokeWidth="3.2"
      />
      <circle cx="32" cy="33" r="9.5" fill="oklch(0.99 0.01 85 / 0.82)" />
      <circle cx="28.4" cy="30.2" r="2.5" fill="oklch(0.7 0.15 44)" />
      <circle cx="35.2" cy="32.4" r="2.1" fill="oklch(0.78 0.13 92)" />
      <circle cx="30.4" cy="36.8" r="1.8" fill="oklch(0.72 0.09 155)" />
    </svg>
  );
}
