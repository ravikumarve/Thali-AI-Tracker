import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FIX_CHIPS,
  applyFixChip,
  makeBlankItem,
  makeCurdItem,
  stepItemPortion,
  type FixChipId,
} from "@/lib/meal-adjustments";
import { DIET_FLAG_QUESTION } from "@/lib/diet-filter";
import { MEAL_SLOTS, defaultSlotForNow, type MealSlot } from "@/lib/meals";
import {
  SCAN_CONTEXT_LABELS,
  confidenceLabel,
  formatPortion,
  sumMacros,
  type ScanContext,
  type ScanItem,
  type ScanResult,
} from "@/lib/scan";
import { cn } from "@/lib/utils";
import {
  Camera,
  Check,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  X,
} from "lucide-react";

const NUMBER_INPUT =
  "h-9 rounded-xl px-2 text-sm font-bold tabular-nums";

function MacroPill({ label, value }: { label: string; value: number }) {
  return (
    <span className="clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
      {label} <span className="text-foreground">{Math.round(value)} g</span>
    </span>
  );
}

function ConfidencePill({ item }: { item: ScanItem }) {
  const label = confidenceLabel(item);
  const tint =
    label === "High"
      ? "bg-clay-mint text-clay-cocoa dark:text-foreground"
      : label === "Medium"
        ? "bg-clay-butter text-clay-cocoa dark:text-foreground"
        : "bg-clay-rose text-clay-cocoa dark:text-foreground";

  return (
    <span
      className={cn(
        "clay-pill shrink-0 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em]",
        tint,
      )}
    >
      {label}
    </span>
  );
}

function ItemCard({
  item,
  index,
  selected,
  expanded,
  onSelect,
  onToggleEdit,
  onStep,
  onApplyChip,
  onRemove,
  onChange,
}: {
  item: ScanItem;
  index: number;
  selected: boolean;
  expanded: boolean;
  onSelect: () => void;
  onToggleEdit: () => void;
  onStep: (direction: 1 | -1) => void;
  onApplyChip: (chip: FixChipId) => void;
  onRemove: () => void;
  onChange: (patch: Partial<ScanItem>) => void;
}) {
  const numberField =
    (key: keyof ScanItem, step = "1") =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const parsed = Number(event.target.value);
      onChange({ [key]: Number.isFinite(parsed) ? parsed : 0 } as Partial<ScanItem>);
    };

  return (
    <li
      className={cn(
        "rounded-[1.25rem] bg-card p-3 transition-shadow",
        selected
          ? "shadow-[var(--clay-shadow-sm)] ring-2 ring-primary/40"
          : "shadow-[var(--clay-shadow-sm)]",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onSelect}
          className="min-w-0 flex-1 text-left"
          aria-label={`Select ${item.name || "item"} to fix`}
        >
          <p className="truncate font-display text-sm font-extrabold">
            {index + 1}. {item.name || "New dish"}
          </p>
          <p className="truncate text-[11px] font-semibold text-muted-foreground">
            {item.local_name ? `${item.local_name} · ` : ""}
            {Math.round(item.grams)} g
          </p>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <ConfidencePill item={item} />
          <button
            type="button"
            onClick={onToggleEdit}
            aria-expanded={expanded}
            aria-label={`Edit ${item.name || "item"} values`}
            className="clay-press grid size-7 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-foreground"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${item.name || "item"}`}
            className="clay-press grid size-7 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-destructive"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full bg-[var(--clay-inset-bg)] p-1">
          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label={`Decrease ${item.portion_unit}`}
            className="clay-press grid size-7 place-items-center rounded-full bg-card text-foreground shadow-[var(--clay-shadow-sm)]"
          >
            <Minus className="size-3.5" />
          </button>
          <span className="min-w-[4.5rem] text-center text-[11px] font-bold tabular-nums">
            {formatPortion(item.portion_value, item.portion_unit)}
          </span>
          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label={`Increase ${item.portion_unit}`}
            className="clay-press grid size-7 place-items-center rounded-full bg-card text-foreground shadow-[var(--clay-shadow-sm)]"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        <p className="font-display text-base font-extrabold tabular-nums">
          {Math.round(item.calories)}
          <span className="ml-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            kcal
          </span>
        </p>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <MacroPill label="P" value={item.protein_g} />
        <MacroPill label="C" value={item.carbs_g} />
        <MacroPill label="F" value={item.fat_g} />
        <MacroPill label="Fibre" value={item.fiber_g} />
      </div>

      {selected ? (
        <div className="mt-3 border-t border-border/50 pt-2.5">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Quick adjust
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {FIX_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => onApplyChip(chip.id)}
                title={chip.hint}
                className="clay-press clay-pill border border-border/70 bg-muted/80 px-2.5 py-1 text-[11px] font-bold text-foreground hover:bg-muted"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {item.reference_note ? (
        <p className="mt-2 rounded-xl bg-clay-butter/60 p-2 text-[11px] leading-4 text-clay-cocoa dark:text-foreground">
          {item.reference_note}
        </p>
      ) : null}

      {item.diet_flag ? (
        <div className="mt-2 rounded-xl bg-clay-rose/70 p-2 text-[11px] leading-4 text-clay-cocoa">
          <p className="font-bold">
            “{item.diet_flag}” — {DIET_FLAG_QUESTION}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onChange({ diet_flag: null })}
              className="clay-press rounded-full bg-card px-2.5 py-1 text-[10px] font-bold"
            >
              Keep it
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="clay-press rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-destructive"
            >
              Remove item
            </button>
          </div>
        </div>
      ) : null}

      {expanded ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <label className="col-span-2 block sm:col-span-5">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              Dish name
            </span>
            <Input
              className="mt-1 h-9"
              value={item.name}
              onChange={(event) => onChange({ name: event.target.value })}
              placeholder="Dish name"
            />
          </label>
          {(
            [
              { key: "grams", label: "Grams" },
              { key: "calories", label: "Kcal" },
              { key: "protein_g", label: "Protein" },
              { key: "carbs_g", label: "Carbs" },
              { key: "fat_g", label: "Fat" },
            ] as const
          ).map((field) => (
            <label key={field.key} className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {field.label}
              </span>
              <Input
                className={cn("mt-1", NUMBER_INPUT)}
                inputMode="decimal"
                value={String(Math.round(item[field.key] * 10) / 10)}
                onChange={numberField(field.key)}
              />
            </label>
          ))}
        </div>
      ) : null}
    </li>
  );
}

export function ScanResultView({
  result,
  context,
  cached,
  saving,
  error,
  onSave,
  onRetake,
}: {
  result: ScanResult;
  context: ScanContext;
  cached: boolean;
  saving: boolean;
  error: string | null;
  onSave: (payload: { items: ScanItem[]; slot: MealSlot }) => Promise<void>;
  onRetake: () => void;
}) {
  const [items, setItems] = useState<ScanItem[]>(result.items);
  const [selected, setSelected] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);
  const [slot, setSlot] = useState<MealSlot>(defaultSlotForNow());
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKcal, setNewKcal] = useState("");

  const totals = useMemo(() => sumMacros(items), [items]);

  const replaceAt = (index: number, next: ScanItem) => {
    setItems((current) => current.map((item, i) => (i === index ? next : item)));
  };

  const removeAt = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    setItems(next);
    setSelected((value) => Math.min(value, Math.max(next.length - 1, 0)));
    setEditing((value) => (value === index ? null : value));
  };

  const applyChipAt = (index: number, chip: FixChipId) => {
    const target = items[index];
    if (!target) return;
    replaceAt(index, applyFixChip(target, chip));
  };

  const addCurd = () => {
    setSelected(items.length);
    setItems([...items, makeCurdItem()]);
  };

  const addManualItem = () => {
    const blank = makeBlankItem();
    const next: ScanItem = {
      ...blank,
      name: newName.trim() || "New dish",
      calories: Math.max(5, Math.round(Number(newKcal) || 0)),
    };
    setSelected(items.length);
    setItems([...items, next]);
    setNewName("");
    setNewKcal("");
    setAdding(false);
    setEditing(items.length);
  };

  const usableItems = items.filter((item) => item.name.trim().length >= 2);

  return (
    <div className="space-y-5">
      {/* Totals */}
      <section className="clay-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Your plate
            </p>
            <p className="mt-1 font-display text-5xl font-extrabold leading-none tabular-nums">
              {totals.calories}
              <span className="ml-2 align-middle text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                kcal
              </span>
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-1.5">
            <span className="clay-pill bg-clay-peach px-2.5 py-1 text-[10px] font-bold text-clay-cocoa dark:text-foreground">
              {SCAN_CONTEXT_LABELS[context]}
            </span>
            {cached ? (
              <span className="clay-pill bg-clay-mint px-2.5 py-1 text-[10px] font-bold text-clay-cocoa dark:text-foreground">
                Cached · no scan used
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Protein", value: totals.protein_g, tint: "bg-clay-mint" },
            { label: "Carbs", value: totals.carbs_g, tint: "bg-clay-butter" },
            { label: "Fat", value: totals.fat_g, tint: "bg-clay-rose" },
            { label: "Fibre", value: totals.fiber_g, tint: "bg-clay-leaf" },
          ].map((macro) => (
            <div key={macro.label} className={cn("rounded-2xl p-3", macro.tint)}>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-clay-cocoa/80 dark:text-foreground/80">
                {macro.label}
              </p>
              <p className="font-display text-lg font-extrabold tabular-nums text-clay-cocoa dark:text-foreground">
                {Math.round(macro.value)} g
              </p>
            </div>
          ))}
        </div>

        {result.notes ? (
          <p className="mt-3 flex items-start gap-2 rounded-2xl bg-muted/60 p-3 text-[11px] leading-5 text-muted-foreground">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            {result.notes}
          </p>
        ) : null}
      </section>

      {/* Items */}
      <section className="clay p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Dishes found
            </p>
            <h2 className="mt-1 font-display text-lg font-extrabold">
              {items.length} item{items.length === 1 ? "" : "s"}
            </h2>
          </div>
          <p className="text-[11px] font-semibold text-muted-foreground">
            Tap any dish for quick fixes
          </p>
        </div>

        <ul className="clay-inset mt-4 space-y-2 rounded-[1.5rem] p-2">
          {items.map((item, index) => (
            <ItemCard
              key={index}
              item={item}
              index={index}
              selected={selected === index}
              expanded={editing === index}
              onSelect={() => setSelected(index)}
              onToggleEdit={() => setEditing(editing === index ? null : index)}
              onStep={(direction) =>
                replaceAt(index, stepItemPortion(item, direction))
              }
              onApplyChip={(chip) => applyChipAt(index, chip)}
              onRemove={() => removeAt(index)}
              onChange={(patch) => replaceAt(index, { ...item, ...patch })}
            />
          ))}
          {items.length === 0 ? (
            <li className="p-4 text-center text-xs font-semibold text-muted-foreground">
              Every dish was removed. Add one back below or retake the photo.
            </li>
          ) : null}
        </ul>

        {/* Plate actions */}
        <div className="mt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Missing something on the plate?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={addCurd}
              className="clay-press clay-pill inline-flex items-center gap-1 border border-border/70 bg-muted/80 px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
            >
              <Plus className="size-3.5" /> Add curd
            </button>
            <button
              type="button"
              onClick={() => setAdding((value) => !value)}
              className="clay-press clay-pill inline-flex items-center gap-1 border border-border/70 bg-muted/80 px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
            >
              <Plus className="size-3.5" /> Add item
            </button>
          </div>

          {adding ? (
            <div className="mt-3 grid gap-2 rounded-2xl bg-muted/60 p-3 sm:grid-cols-[1.6fr_0.8fr_auto]">
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Dish
                </span>
                <Input
                  className="mt-1 h-9"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="e.g. Aloo paratha"
                  maxLength={64}
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Kcal
                </span>
                <Input
                  className="mt-1 h-9"
                  inputMode="numeric"
                  value={newKcal}
                  onChange={(event) => setNewKcal(event.target.value)}
                  placeholder="e.g. 300"
                />
              </label>
              <Button
                className="h-9 self-end"
                onClick={addManualItem}
                disabled={newName.trim().length < 2}
              >
                <Plus className="size-4" /> Add
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      {/* Save */}
      <section className="clay p-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          Meal type
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MEAL_SLOTS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSlot(option.value)}
              aria-pressed={slot === option.value}
              className={cn(
                "clay-press rounded-2xl px-3 py-2.5 text-xs font-bold",
                slot === option.value
                  ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                  : "bg-card text-muted-foreground shadow-[var(--clay-shadow-sm)]",
              )}
            >
              <span aria-hidden className="mr-1">
                {option.emoji}
              </span>
              {option.label}
            </button>
          ))}
        </div>

        {error ? (
          <p className="mt-3 rounded-2xl bg-destructive/10 p-3 text-xs font-semibold leading-5 text-destructive">
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button
            className="flex-1"
            disabled={saving || usableItems.length === 0}
            onClick={() => void onSave({ items: usableItems, slot })}
          >
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Saving
              </>
            ) : (
              <>
                <Check className="size-4" /> Save to my day
              </>
            )}
          </Button>
          <Button variant="secondary" onClick={onRetake} disabled={saving}>
            <Camera className="size-4" /> Retake
          </Button>
        </div>

        <p className="mt-3 text-center text-[11px] leading-5 text-muted-foreground">
          AI estimate, not medical advice. Portions, oil and recipes all move
          the numbers — adjust anything that looks off.
        </p>
      </section>
    </div>
  );
}
