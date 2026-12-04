import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-3xl font-extrabold text-balance sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function PhaseChip({ phase, className }: { phase: number; className?: string }) {
  return (
    <span
      className={
        "clay-pill inline-flex items-center gap-1.5 bg-clay-butter/70 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-clay-cocoa " +
        (className ?? "")
      }
    >
      <span className="size-1.5 rounded-full bg-primary" />
      Phase {phase}
    </span>
  );
}
