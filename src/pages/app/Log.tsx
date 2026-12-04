import { AppShell } from "@/components/app/app-shell";
import { PageHeader, PhaseChip } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { applyDietFlags } from "@/lib/diet-filter";
import { stepItemPortion } from "@/lib/meal-adjustments";
import { MEAL_SLOTS, defaultSlotForNow, type MealSlot } from "@/lib/meals";
import { formatPortion, sumMacros } from "@/lib/scan";
import {
  logItemFromFood,
  parseMealText,
  quickManualItem,
  type CatalogueFood,
  type ParsedLogItem,
} from "@/lib/text-log";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  BookOpen,
  Check,
  ChevronDown,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Utensils,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

const EXAMPLES = [
  "2 roti, 1 katori dal tadka, 1 katori chawal",
  "ek plate chole bhature aur ek glass lassi",
  "1 katori paneer butter masala, 2 roti",
  "poha and 1 cup chai",
];

/** Minimal SpeechRecognition surface so we do not pull in DOM lib extensions. */
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function MacroPill({ label, value }: { label: string; value: number }) {
  return (
    <span className="clay-pill bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
      {label} <span className="text-foreground">{Math.round(value)} g</span>
    </span>
  );
}

function PlateRow({
  item,
  changing,
  onRemove,
}: {
  item: ParsedLogItem;
  changing: (next: ParsedLogItem) => void;
  onRemove: () => void;
}) {
  return (
    <li className="rounded-[1.25rem] bg-card p-3 shadow-[var(--clay-shadow-sm)]">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-extrabold">
            {item.name}
          </p>
          <p className="truncate text-[11px] font-semibold text-muted-foreground">
            {item.local_name ? `${item.local_name} · ` : ""}
            {Math.round(item.grams)} g
          </p>
        </div>
        <p className="shrink-0 font-display text-sm font-extrabold tabular-nums">
          {Math.round(item.calories)} kcal
        </p>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${item.name}`}
          className="clay-press grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full bg-[var(--clay-inset-bg)] p-1">
          <button
            type="button"
            onClick={() => changing(stepItemPortion(item, -1) as ParsedLogItem)}
            aria-label={`Decrease ${item.portion_unit}`}
            className="clay-press grid size-7 place-items-center rounded-full bg-card shadow-[var(--clay-shadow-sm)]"
          >
            <Minus className="size-3.5" />
          </button>
          <span className="min-w-[4.5rem] text-center text-[11px] font-bold tabular-nums">
            {formatPortion(item.portion_value, item.portion_unit)}
          </span>
          <button
            type="button"
            onClick={() => changing(stepItemPortion(item, 1) as ParsedLogItem)}
            aria-label={`Increase ${item.portion_unit}`}
            className="clay-press grid size-7 place-items-center rounded-full bg-card shadow-[var(--clay-shadow-sm)]"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <MacroPill label="P" value={item.protein_g} />
          <MacroPill label="C" value={item.carbs_g} />
          <MacroPill label="F" value={item.fat_g} />
        </div>
      </div>
    </li>
  );
}

export default function Log() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const profile = useQuery(api.profiles.mine);
  const catalogue = useQuery(api.foods.catalogue);
  const favorites = useQuery(api.favorites.list);
  const saveMeal = useMutation(api.meals.save);
  const saveFavorite = useMutation(api.favorites.save);
  const logFavorite = useMutation(api.favorites.log);
  const removeFavorite = useMutation(api.favorites.remove);

  const [text, setText] = useState("");
  const [plate, setPlate] = useState<ParsedLogItem[]>([]);
  const [slot, setSlot] = useState<MealSlot>(defaultSlotForNow());
  const [mode, setMode] = useState<"text" | "voice" | "manual">("text");
  const [saving, setSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const [search, setSearch] = useState("");
  const [showCatalogue, setShowCatalogue] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualKcal, setManualKcal] = useState("");
  const [favoriteLabel, setFavoriteLabel] = useState("");
  const [busyFavorite, setBusyFavorite] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const foods = useMemo(
    () => (catalogue ?? []) as CatalogueFood[],
    [catalogue],
  );
  const parsed = useMemo(
    () => (text.trim() ? parseMealText(text, foods) : null),
    [text, foods],
  );

  const dietType = profile?.diet_type ?? "non_vegetarian";
  const flaggedPlate = useMemo(
    () => applyDietFlags(plate, dietType),
    [plate, dietType],
  );
  const totals = useMemo(() => sumMacros(plate), [plate]);

  const filteredFoods = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return foods.slice(0, 12);
    return foods
      .filter((food) =>
        [food.name, food.local_name ?? "", ...food.aliases]
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
      .slice(0, 12);
  }, [foods, search]);

  const addParsed = () => {
    if (!parsed || parsed.items.length === 0) return;
    setPlate((current) => [...current, ...parsed.items]);
    setText("");
    toast.success(
      `${parsed.items.length} dish${parsed.items.length === 1 ? "" : "es"} added to the plate.`,
    );
  };

  const addFood = (food: CatalogueFood) => {
    setPlate((current) => [...current, logItemFromFood(food)]);
    toast.success(`${food.name} added.`);
  };

  const addManual = () => {
    const kcal = Number(manualKcal);
    if (manualName.trim().length < 2 || !Number.isFinite(kcal) || kcal <= 0) {
      toast.error("Add a dish name and its calories.");
      return;
    }
    setPlate((current) => [
      ...current,
      quickManualItem(manualName.trim(), kcal),
    ]);
    setMode("manual");
    setManualName("");
    setManualKcal("");
    toast.success("Added. Edit the number any time on the plate.");
  };

  const toggleVoice = () => {
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      toast.error(
        "This browser has no speech input. Type the meal instead — parsing works the same.",
      );
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = Array.from({ length: event.results.length })
        .map((_, index) => event.results[index]?.[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (transcript) {
        setText(transcript);
        setMode("voice");
      }
    };
    recognition.onerror = () => {
      setListening(false);
      toast.error("Could not hear that. Try again or type it.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      toast.error("Microphone is unavailable right now.");
    }
  };

  const handleSave = async () => {
    if (plate.length === 0) return;
    setSaving(true);
    try {
      await saveMeal({
        client_id: crypto.randomUUID(),
        slot,
        source: mode,
        items: plate.map((item) => ({
          name: item.name,
          local_name: item.local_name ?? undefined,
          portion_value: item.portion_value,
          portion_unit: item.portion_unit,
          grams: item.grams,
          calories: item.calories,
          protein_g: item.protein_g,
          carbs_g: item.carbs_g,
          fat_g: item.fat_g,
          fiber_g: item.fiber_g,
          confidence: item.confidence,
          flagged: item.diet_flag !== null,
        })),
        needs_review: plate.some((item) => item.diet_flag),
      });
      toast.success("Logged. Today's ring just moved.");
      navigate("/today");
    } catch {
      toast.error("That meal could not be saved. Check your connection.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFavorite = async () => {
    if (plate.length === 0) {
      toast.error("Add dishes to the plate first.");
      return;
    }
    const label =
      favoriteLabel.trim() ||
      `${plate[0]?.name ?? "My thali"}${plate.length > 1 ? ` + ${plate.length - 1}` : ""}`;
    setBusyFavorite("save");
    try {
      await saveFavorite({
        label,
        items: plate.map((item) => ({
          name: item.name,
          local_name: item.local_name ?? undefined,
          portion_value: item.portion_value,
          portion_unit: item.portion_unit,
          grams: item.grams,
          calories: item.calories,
          protein_g: item.protein_g,
          carbs_g: item.carbs_g,
          fat_g: item.fat_g,
          fiber_g: item.fiber_g,
        })),
      });
      setFavoriteLabel("");
      toast.success(`Saved “${label}” to your thalis.`);
    } catch {
      toast.error("Could not save this thali. Please try again.");
    } finally {
      setBusyFavorite(null);
    }
  };

  const handleLogFavorite = async (favoriteId: Id<"favorites">, label: string) => {
    setBusyFavorite(favoriteId);
    try {
      await logFavorite({
        favorite_id: favoriteId,
        client_id: crypto.randomUUID(),
        slot,
      });
      toast.success(`${label} logged for ${slot}.`);
      navigate("/today");
    } catch {
      toast.error("Could not log that thali. Please try again.");
    } finally {
      setBusyFavorite(null);
    }
  };

  const handleRemoveFavorite = async (
    favoriteId: Id<"favorites">,
    label: string,
  ) => {
    setBusyFavorite(favoriteId);
    try {
      await removeFavorite({ favorite_id: favoriteId });
      toast.success(`${label} removed.`);
    } catch {
      toast.error("Could not remove that thali.");
    } finally {
      setBusyFavorite(null);
    }
  };

  const firstName =
    profile?.name?.trim().split(/\s+/)[0] ||
    user?.name?.trim().split(/\s+/)[0];

  return (
    <AppShell active="log">
      <PageHeader
        eyebrow={`Text · voice · catalogue${firstName ? ` · ${firstName}` : ""}`}
        title="Log a meal"
        description="Type it how you'd say it — “2 roti, 1 katori dal” — or pick from the Indian food catalogue. No AI call, no scan limit."
        action={<PhaseChip phase={4} />}
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-5">
          {/* Text + voice */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="clay-lg p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Say or type it
                </p>
                <h2 className="mt-1 font-display text-xl font-extrabold">
                  What did you eat?
                </h2>
              </div>
              <button
                type="button"
                onClick={toggleVoice}
                aria-pressed={listening}
                className={cn(
                  "clay-press grid size-11 place-items-center rounded-2xl shadow-[var(--clay-shadow-sm)]",
                  listening
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground",
                )}
                aria-label={listening ? "Stop listening" : "Speak the meal"}
              >
                {listening ? (
                  <MicOff className="size-5" />
                ) : (
                  <Mic className="size-5" />
                )}
              </button>
            </div>

            <label className="mt-3 block">
              <span className="sr-only">Meal description</span>
              <textarea
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setMode("text");
                }}
                rows={3}
                maxLength={300}
                placeholder="2 roti, 1 katori dal tadka, ek plate chawal…"
                className="w-full resize-none rounded-[1.25rem] border border-border/60 bg-[var(--clay-inset-bg)] p-4 text-sm font-semibold leading-6 shadow-[var(--clay-shadow-inset)] outline-none placeholder:text-muted-foreground/70 focus-visible:ring-4 focus-visible:ring-ring/25"
              />
            </label>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    setText(example);
                    setMode("text");
                  }}
                  className="clay-press clay-pill bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground hover:text-foreground"
                >
                  {example}
                </button>
              ))}
            </div>

            {parsed ? (
              <div className="mt-4 rounded-[1.25rem] bg-[var(--clay-inset-bg)] p-3 shadow-[var(--clay-shadow-inset)]">
                {parsed.items.length === 0 ? (
                  <p className="text-xs font-semibold leading-5 text-muted-foreground">
                    Nothing in that sentence matched the catalogue yet. Try a
                    dish name, e.g. “dal”, “roti”, “idli”.
                  </p>
                ) : (
                  <>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                      Read as · {sumMacros(parsed.items).calories} kcal
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {parsed.items.map((item, index) => (
                        <li
                          key={`${item.catalogue_slug}-${index}`}
                          className="flex items-center justify-between gap-2 text-xs font-semibold"
                        >
                          <span className="min-w-0 truncate">
                            {formatPortion(item.portion_value, item.portion_unit)}{" "}
                            {item.name}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {Math.round(item.calories)} kcal
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Button className="mt-3 h-9 w-full" size="sm" onClick={addParsed}>
                      <Plus className="size-3.5" /> Add{" "}
                      {parsed.items.length === 1
                        ? "to plate"
                        : `${parsed.items.length} dishes to plate`}
                    </Button>
                  </>
                )}
                {parsed.unmatched.length > 0 ? (
                  <p className="mt-2 text-[10px] font-semibold leading-4 text-muted-foreground">
                    Not in the catalogue: {parsed.unmatched.join(" · ")} — add
                    it by hand below.
                  </p>
                ) : null}
              </div>
            ) : null}

            {mode === "voice" ? (
              <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-primary-ink">
                Logged from voice
              </p>
            ) : null}
          </motion.section>

          {/* Plate */}
          <section className="clay p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Your plate
                </p>
                <h2 className="mt-1 font-display text-xl font-extrabold">
                  {totals.calories} kcal
                </h2>
              </div>
              <span className="grid size-10 place-items-center rounded-2xl bg-clay-butter text-clay-cocoa dark:text-foreground">
                <Utensils className="size-5" />
              </span>
            </div>

            {plate.length === 0 ? (
              <div className="clay-inset mt-3 rounded-2xl p-5 text-center">
                <span className="text-3xl" aria-hidden>
                  🍽️
                </span>
                <p className="mt-1 font-display text-sm font-bold">
                  Nothing on the plate yet
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  Add from the sentence above, the catalogue, or type a dish and
                  its calories by hand.
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {flaggedPlate.map((item, index) => (
                  <div key={`${item.name}-${index}`}>
                    <PlateRow
                      item={item}
                      changing={(next) =>
                        setPlate((current) =>
                          current.map((row, i) => (i === index ? next : row)),
                        )
                      }
                      onRemove={() =>
                        setPlate((current) =>
                          current.filter((_, i) => i !== index),
                        )
                      }
                    />
                    {item.diet_flag ? (
                      <p className="mt-1 rounded-xl bg-clay-rose/60 px-3 py-1.5 text-[10px] font-bold text-clay-cocoa dark:text-foreground">
                        “{item.diet_flag}” is outside your{" "}
                        {dietType.replace("_", "-")} preference. Keep it or
                        remove the dish.
                      </p>
                    ) : null}
                  </div>
                ))}
              </ul>
            )}

            <div className="mt-3 grid gap-2 sm:grid-cols-[1.2fr_0.8fr_auto]">
              <Input
                value={manualName}
                onChange={(event) => setManualName(event.target.value)}
                placeholder="Dish name (e.g. ghar ka paneer)"
                maxLength={64}
                aria-label="Dish name"
              />
              <Input
                value={manualKcal}
                onChange={(event) => setManualKcal(event.target.value)}
                inputMode="numeric"
                placeholder="Kcal"
                aria-label="Calories"
              />
              <Button className="h-9" variant="secondary" onClick={addManual}>
                <Plus className="size-4" /> Add
              </Button>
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

            <Button
              className="mt-4 w-full"
              disabled={saving || plate.length === 0}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Saving
                </>
              ) : (
                <>
                  <Check className="size-4" /> Save {slot}
                </>
              )}
            </Button>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input
                value={favoriteLabel}
                onChange={(event) => setFavoriteLabel(event.target.value)}
                placeholder="Name this thali (e.g. Sunday lunch)"
                maxLength={60}
                aria-label="Favourite name"
              />
              <Button
                variant="secondary"
                className="shrink-0"
                onClick={() => void handleSaveFavorite()}
                disabled={busyFavorite !== null || plate.length === 0}
              >
                <Star className="size-4" /> Save as usual
              </Button>
            </div>
          </section>
        </div>

        <div className="space-y-5">
          {/* Catalogue */}
          <section className="clay p-5">
            <button
              type="button"
              onClick={() => setShowCatalogue((value) => !value)}
              className="flex w-full items-start justify-between gap-3 text-left"
              aria-expanded={showCatalogue}
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Food catalogue
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold">
                  {foods.length > 0
                    ? `${foods.length} Indian dishes`
                    : "Loading dishes…"}
                </h2>
              </div>
              <ChevronDown
                className={cn(
                  "mt-1 size-5 shrink-0 text-muted-foreground transition-transform",
                  showCatalogue && "rotate-180",
                )}
              />
            </button>

            {showCatalogue ? (
              <>
                <label className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--clay-inset-bg)] px-3 shadow-[var(--clay-shadow-inset)]">
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search dal, paneer, dosa, chai…"
                    className="border-0 bg-transparent shadow-none focus-visible:ring-0"
                  />
                </label>

                <ul className="mt-2 max-h-[22rem] space-y-1.5 overflow-y-auto pr-1">
                  {filteredFoods.map((food) => (
                    <li
                      key={food.slug}
                      className="flex items-center gap-2 rounded-xl bg-card p-2 shadow-[var(--clay-shadow-sm)]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{food.name}</p>
                        <p className="truncate text-[10px] font-semibold text-muted-foreground">
                          {formatPortion(
                            food.default_portion.value,
                            food.default_portion.unit,
                          )}{" "}
                          · {Math.round(food.per_100g.calories)} kcal/100 g
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addFood(food)}
                        aria-label={`Add ${food.name}`}
                        className="clay-press grid size-7 shrink-0 place-items-center rounded-lg bg-clay-mint text-clay-cocoa dark:text-foreground"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </li>
                  ))}
                  {filteredFoods.length === 0 ? (
                    <li className="p-3 text-center text-[11px] font-semibold text-muted-foreground">
                      No dish matches “{search}”. Add it by hand on the plate.
                    </li>
                  ) : null}
                </ul>

                <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-4 text-muted-foreground">
                  <BookOpen className="mt-0.5 size-3 shrink-0" />
                  Hand-written rounded estimates, not lab measurements or data
                  taken from IFCT/USDA. Every row stores this caveat.
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Every dish ships with per-100 g values, a katori/roti portion and
                Hinglish aliases — browse and tap to add.
              </p>
            )}
          </section>

          {/* Favourites */}
          <section className="clay p-5">
            <div className="flex items-center gap-2">
              <Star className="size-4 text-primary" />
              <h2 className="font-display text-lg font-extrabold">
                Your saved thalis
              </h2>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              One tap logs the whole plate, including a “3 katori dal” Sunday
              lunch.
            </p>

            {!favorites ? (
              <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : favorites.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-muted/60 p-3 text-[11px] leading-5 text-muted-foreground">
                Nothing saved yet. Build a plate and tap “Save as usual”.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {favorites.map((favorite) => (
                  <li
                    key={favorite._id}
                    className="rounded-[1.25rem] bg-card p-3 shadow-[var(--clay-shadow-sm)]"
                  >
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">
                          {favorite.label}
                        </p>
                        <p className="text-[10px] font-semibold text-muted-foreground">
                          {Math.round(favorite.calories)} kcal ·{" "}
                          {favorite.items.length} item
                          {favorite.items.length === 1 ? "" : "s"}
                          {favorite.use_count > 0
                            ? ` · used ${favorite.use_count}×`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleLogFavorite(favorite._id, favorite.label)
                        }
                        disabled={busyFavorite === favorite._id}
                        className="clay-press grid size-7 shrink-0 place-items-center rounded-lg bg-clay-mint text-clay-cocoa disabled:opacity-50 dark:text-foreground"
                        aria-label={`Log ${favorite.label}`}
                      >
                        {busyFavorite === favorite._id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Plus className="size-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveFavorite(favorite._id, favorite.label)
                        }
                        disabled={busyFavorite === favorite._id}
                        className="clay-press grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-destructive disabled:opacity-50"
                        aria-label={`Remove ${favorite.label}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 truncate text-[10px] font-semibold text-muted-foreground">
                      {favorite.items.map((item) => item.name).join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => {
                setShowCatalogue(true);
                toast.info("Add dishes, then name and save the thali above.");
              }}
            >
              <Sparkles className="size-4" /> Build a new usual
            </Button>
          </section>

          <p className="text-center text-[10px] leading-4 text-muted-foreground">
            Text, voice and catalogue logging are free and unlimited. Photo
            scans have their own daily limit.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
