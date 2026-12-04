import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function ChoiceCard({
  selected,
  onSelect,
  title,
  description,
  emoji,
  trailing,
  badge,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: string;
  emoji?: string;
  trailing?: ReactNode;
  /** Small "Recommended" / "Maximum" label next to the title. */
  badge?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "clay-press flex w-full items-start gap-3 rounded-[1.5rem] bg-card p-4 text-left shadow-[var(--clay-shadow-sm)] outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring/30",
        selected && "bg-clay-peach/55 ring-2 ring-primary",
      )}
    >
      {emoji ? (
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-background/60 text-lg"
          aria-hidden
        >
          {emoji}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-display text-base font-extrabold">{title}</span>
          {badge ? (
            <span className="rounded-full bg-clay-butter px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-clay-cocoa dark:text-foreground">
              {badge}
            </span>
          ) : null}
          {selected ? (
            <span className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3" strokeWidth={3} />
            </span>
          ) : null}
        </span>
        {description ? (
          <span className="mt-1 block text-xs leading-5 text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0 self-center">{trailing}</span> : null}
    </button>
  );
}
