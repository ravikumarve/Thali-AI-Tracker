import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { motion, type Variants } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Flame,
  IndianRupee,
  Languages,
  Leaf,
  Lock,
  Mail,
  Smartphone,
  Sparkles,
  Utensils,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] },
  },
};

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

const DISHES = [
  "Rajma chawal",
  "Poha",
  "Masala dosa",
  "Chole bhature",
  "Paneer bhurji",
  "Idli sambar",
  "Dal tadka",
  "Aloo paratha",
  "Vada pav",
  "Khichdi",
  "Biryani",
  "Chai",
];

const FEATURES = [
  {
    icon: Utensils,
    tint: "bg-clay-peach",
    title: "Any Indian meal",
    body: "Dal, sabzi, biryani, dosa, chaat, a full thali. Every dish is identified on its own — not blended into a single guess.",
  },
  {
    icon: Sparkles,
    tint: "bg-clay-saffron",
    title: "Katori and roti portions",
    body: "Katori (150 ml), roti, ladle, plate, glass, piece. Adjust a portion with your thumb and the numbers follow.",
  },
  {
    icon: Leaf,
    tint: "bg-clay-mint",
    title: "Your diet, respected",
    body: "Veg, non-veg, eggetarian, vegan or Jain. Every scan is checked against your diet, and anything that looks off — chicken in a veg thali, onion in Jain — is flagged for you to keep or remove.",
  },
  {
    icon: Languages,
    tint: "bg-clay-lavender",
    title: "Search and log in Hinglish",
    body: "Search 300+ dishes by English or Hinglish name, type “do roti aur ek katori dal”, or say it out loud. Save the meals you repeat for one-tap logging.",
  },
  {
    icon: IndianRupee,
    tint: "bg-clay-rose",
    title: "Free scans, rupee pricing",
    body: "Three AI scans a day are free and manual logging always is. Pro is ₹199 a month or ₹1,499 a year, with a 3-day trial and no surprise renewals.",
  },
  {
    icon: Smartphone,
    tint: "bg-clay-sky",
    title: "Light on low-end phones",
    body: "Photos are compressed before upload, the app stays small, and logs queue when the network drops. Built to feel quick on a 3 GB Android phone.",
  },
];

// Voice logging and the full dish catalogue are not live yet.
const COMING_SOON_FEATURE = "Search and log in Hinglish";

const DIETS = [
  {
    label: "Veg",
    emoji: "🥬",
    body: "Non-veg items are flagged on every scan.",
    tint: "bg-clay-leaf",
  },
  {
    label: "Non-veg",
    emoji: "🍗",
    body: "Eggs, chicken, fish and meat included.",
    tint: "bg-clay-rose",
  },
  {
    label: "Eggetarian",
    emoji: "🥚",
    body: "Veg plus eggs, no meat.",
    tint: "bg-clay-butter",
  },
  {
    label: "Vegan",
    emoji: "🌱",
    body: "No dairy, ghee or curd.",
    tint: "bg-clay-mint",
  },
  {
    label: "Jain",
    emoji: "🪔",
    body: "No onion, garlic or root vegetables.",
    tint: "bg-clay-lavender",
  },
];

const FAQS = [
  {
    q: "How accurate is a photo scan?",
    a: "Thali AI identifies each dish separately, then runs reference checks against expected ranges for Indian dishes. Anything more than 35% outside the expected range is flagged so you can adjust the portion before saving. It is still an estimate: a home-cooked dal with extra ghee will read higher than a restaurant one.",
  },
  {
    q: "What happens to my meal photos?",
    a: "Photos are compressed on your phone, analysed on our servers and deleted right after the result, unless you choose to keep them in private storage. Your API keys never live in the app.",
  },
  {
    q: "Do I need a subscription?",
    a: "No. Manual logging from the Indian food catalogue is free forever, and the free plan includes three AI scans a day. Pro, which removes the limit, is coming soon. Prices are in INR and will be shown clearly before any 3-day trial begins.",
  },
  {
    q: "Will it work on my phone?",
    a: "Thali AI is Android-first and built to stay smooth on 3 GB RAM phones, with compressed photos and logging that survives patchy data. It also runs in the browser, so you can try it before installing anything.",
  },
  {
    q: "Is this medical advice?",
    a: "No. Thali AI provides general wellness estimates. It does not diagnose or treat any condition. If you are pregnant, diabetic or following a medically supervised diet, speak to your doctor or dietitian.",
  },
];

function HeroRing() {
  return (
    <div className="relative grid place-items-center">
      <svg viewBox="0 0 200 200" className="size-44 -rotate-90">
        <circle
          cx="100"
          cy="100"
          r="82"
          fill="none"
          stroke="var(--clay-track)"
          strokeWidth="13"
        />
        <circle
          cx="100"
          cy="100"
          r="82"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={`${2 * Math.PI * 82 * 0.36} ${2 * Math.PI * 82}`}
        />
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-4xl font-extrabold leading-none">670</p>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          of 1,850 kcal
        </p>
        <p className="mt-1 text-[10px] font-semibold text-primary-ink">
          36% of your day
        </p>
      </div>
    </div>
  );
}

function ComingSoon() {
  return (
    <span className="clay-pill inline-flex shrink-0 items-center bg-muted px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
      Coming soon
    </span>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[23rem]">
      <div className="clay-lg relative z-10 p-4">
        <div className="rounded-[1.9rem] bg-[var(--clay-inset-bg)] p-4 shadow-[var(--clay-shadow-inset)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Lunch · 1:12 PM
              </p>
              <p className="font-display text-lg font-extrabold leading-tight">
                Home thali
              </p>
            </div>
            <span className="clay-pill flex items-center gap-1 bg-clay-butter px-2.5 py-1 text-[10px] font-bold text-clay-cocoa dark:text-foreground">
              <Flame className="size-3" /> 6 day streak
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <HeroRing />
            <div className="flex-1 space-y-2.5">
              {[
                { label: "Protein", value: "24 g", width: "62%", color: "var(--chart-2)" },
                { label: "Carbs", value: "71 g", width: "78%", color: "var(--chart-4)" },
                { label: "Fat", value: "19 g", width: "45%", color: "var(--chart-3)" },
              ].map((macro) => (
                <div key={macro.label}>
                  <div className="flex items-baseline justify-between text-[10px] font-bold">
                    <span>{macro.label}</span>
                    <span className="text-muted-foreground">{macro.value}</span>
                  </div>
                  <div className="clay-track mt-1 h-2 overflow-hidden rounded-full">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: macro.width, background: macro.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            {[
              { emoji: "🫓", name: "2 roti", kcal: "208 kcal", unit: "80 g" },
              { emoji: "🥣", name: "Dal tadka", kcal: "182 kcal", unit: "1 katori · 180 g" },
              { emoji: "🧀", name: "Paneer butter masala", kcal: "246 kcal", unit: "1 katori · 160 g" },
              { emoji: "🥗", name: "Kachumber salad", kcal: "34 kcal", unit: "1 plate · 90 g" },
            ].map((item) => (
              <div
                key={item.name}
                className="flex items-center gap-2.5 rounded-2xl bg-card/80 px-3 py-2 shadow-[var(--clay-shadow-sm)]"
              >
                <span className="text-base" aria-hidden>
                  {item.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{item.name}</p>
                  <p className="text-[10px] font-semibold text-muted-foreground">
                    {item.unit}
                  </p>
                </div>
                <span className="text-[11px] font-bold">{item.kcal}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <span className="clay-pill bg-clay-mint px-2.5 py-1 text-[10px] font-bold text-clay-cocoa dark:text-foreground">
              High confidence · 92%
            </span>
            <span className="text-[10px] font-bold text-muted-foreground">
              670 kcal total
            </span>
          </div>
        </div>
      </div>

      <div className="clay-pill absolute -left-3 top-24 z-20 hidden bg-clay-lavender px-3 py-2 text-[11px] font-bold text-clay-cocoa shadow-[var(--clay-shadow)] sm:block dark:text-foreground">
        1 katori = 150 ml
      </div>
      <div className="clay-pill absolute -right-2 bottom-16 z-20 hidden max-w-[11rem] bg-clay-butter px-3 py-2 text-[11px] font-bold text-clay-cocoa shadow-[var(--clay-shadow)] sm:block dark:text-foreground">
        “do roti aur ek katori dal”
      </div>
      <div
        className="clay-blob -left-10 top-6 size-32 bg-clay-mint"
        aria-hidden
      />
      <div
        className="clay-blob -right-8 bottom-4 size-24 bg-clay-rose"
        aria-hidden
      />
    </div>
  );
}

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const [billing, setBilling] = useState<"annual" | "monthly">("annual");
  const appHref = isAuthenticated ? "/today" : "/auth?returnTo=%2Ftoday";
  const ctaLabel = isAuthenticated ? "Open app" : "Start free";

  const price = billing === "annual" ? "₹1,499" : "₹199";
  const period = billing === "annual" ? "/year" : "/month";

  return (
    <div className="overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-50 px-3 pt-3">
        <div className="clay mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Thali AI home">
            <BrandMark className="size-10" />
            <span className="font-display text-xl font-extrabold leading-none">
              Thali AI
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Sections">
            {[
              { href: "#how", label: "How it works" },
              { href: "#indian", label: "Why Thali AI" },
              { href: "#pricing", label: "Pricing" },
              { href: "#faq", label: "FAQ" },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-full px-3.5 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle className="hidden sm:grid" />
            <Button asChild size="sm" className="rounded-full px-4">
              <Link to={appHref}>
                {ctaLabel}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 lg:pt-20">
        {/* Decorative blobs stay behind the phone, never over the copy. */}
        <div
          className="clay-blob -top-12 right-0 hidden size-56 bg-clay-butter lg:block"
          aria-hidden
        />
        <div
          className="clay-blob -right-12 top-64 hidden size-44 bg-clay-lavender lg:block"
          aria-hidden
        />

        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <motion.div initial="hidden" animate="show" variants={stagger}>
            <motion.span
              variants={fadeUp}
              className="clay-pill inline-flex items-center gap-2 bg-card px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground shadow-[var(--clay-shadow-sm)]"
            >
              <span className="size-1.5 rounded-full bg-primary" />
              AI nutrition for Indian food
            </motion.span>

            <motion.h1
              variants={fadeUp}
              className="mt-5 font-display text-5xl font-extrabold leading-[1.02] text-balance text-foreground sm:text-6xl"
            >
              Snap your thali.
              <br />
              Know your <span className="text-saffron-ink">macros.</span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              className="mt-5 max-w-xl text-base leading-7 text-muted-foreground text-pretty sm:text-lg"
            >
              Point your camera at any Indian meal and get calories, protein,
              carbs and fat in seconds. Portions come back in{" "}
              <strong className="font-bold text-foreground">
                katori and roti
              </strong>
              , filtered to your diet and priced in rupees.
            </motion.p>

            <motion.div variants={fadeUp} className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to={appHref}>
                  {isAuthenticated ? "Open Thali AI" : "Start free — 3 scans a day"}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <a href="#how">See how a scan works</a>
              </Button>
            </motion.div>

            <motion.div
              variants={fadeUp}
              className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-muted-foreground"
            >
              {["No card required", "Photos deleted after analysis", "Priced in rupees"].map(
                (item) => (
                  <span key={item} className="inline-flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" />
                    {item}
                  </span>
                ),
              )}
            </motion.div>

            <motion.div variants={fadeUp} className="mt-7">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Portions you already use
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {["Katori", "Roti", "Ladle", "Plate", "Glass", "Piece"].map(
                  (unit) => (
                    <span
                      key={unit}
                      className="clay-pill bg-card px-3 py-1.5 text-[11px] font-bold text-foreground shadow-[var(--clay-shadow-sm)]"
                    >
                      {unit}
                    </span>
                  ),
                )}
              </div>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <HeroVisual />
          </motion.div>
        </div>
      </section>

      {/* Dish strip */}
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="clay flex flex-wrap items-center justify-center gap-2 px-4 py-4">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Recognises your plate
          </span>
          {DISHES.map((dish, index) => (
            <span
              key={dish}
              className={cn(
                "clay-pill px-3 py-1.5 text-[11px] font-bold text-clay-cocoa",
                [
                  "bg-clay-mint",
                  "bg-clay-butter",
                  "bg-clay-lavender",
                  "bg-clay-rose",
                  "bg-clay-sky",
                ][index % 5],
              )}
            >
              {dish}
            </span>
          ))}
          <span className="clay-pill inline-flex items-center gap-1.5 bg-muted px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            300+ dishes · coming soon
          </span>
        </div>
      </section>

      {/* Who it's for */}
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.25 }}
          variants={stagger}
        >
          <motion.div
            variants={fadeUp}
            className="mb-4 flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 className="font-display text-2xl font-extrabold">
              Built around your goal
            </h2>
            <p className="text-xs font-semibold text-muted-foreground">
              Weight loss · training · vegetarian protein
            </p>
          </motion.div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                emoji: "⚖️",
                title: "Losing weight",
                body: "See what one more roti or an extra spoon of ghee costs, without weighing every bite.",
                tint: "bg-clay-peach",
              },
              {
                emoji: "🏋️",
                title: "Training for protein",
                body: "Track protein across dal, paneer, curd and eggs, and know whether today’s thali got you there.",
                tint: "bg-clay-saffron",
              },
              {
                emoji: "🥬",
                title: "Vegetarian or Jain",
                body: "Veg, vegan and Jain settings that hold across the catalogue, the text parser and every AI suggestion.",
                tint: "bg-clay-mint",
              },
            ].map((audience) => (
              <motion.article
                key={audience.title}
                variants={fadeUp}
                className="clay flex items-start gap-3 p-5"
              >
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-2xl text-xl",
                    audience.tint,
                  )}
                  aria-hidden
                >
                  {audience.emoji}
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold">
                    {audience.title}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {audience.body}
                  </p>
                </div>
              </motion.article>
            ))}
          </div>
        </motion.div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-28 px-4 py-16 sm:px-6">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.3 }}
          variants={stagger}
        >
          <motion.p
            variants={fadeUp}
            className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary-ink"
          >
            Three taps, one thali
          </motion.p>
          <motion.h2
            variants={fadeUp}
            className="mt-2 max-w-2xl font-display text-3xl font-extrabold text-balance sm:text-4xl"
          >
            From “what’s in this?” to a logged meal in under a minute.
          </motion.h2>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Snap the plate",
                body: "Open the camera from your dashboard. Photos are compressed on device, so slow networks and small phones cope.",
                tint: "bg-clay-peach",
              },
              {
                step: "02",
                title: "Read the thali",
                body: "Gemini vision, prompted as an Indian nutritionist, names each dish and estimates katori, roti and grams — including the ghee.",
                tint: "bg-clay-saffron",
              },
              {
                step: "03",
                title: "Fix it and save",
                body: "Check per-dish macros and confidence, adjust a portion in one tap, then save the meal to your day.",
                tint: "bg-clay-peach",
              },
            ].map((item) => (
              <motion.article
                key={item.step}
                variants={fadeUp}
                className="clay p-6"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "grid size-11 place-items-center rounded-2xl font-display text-sm font-extrabold text-clay-cocoa",
                      item.tint,
                    )}
                  >
                    {item.step}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    Thali AI
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-extrabold">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {item.body}
                </p>
              </motion.article>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Why Thali AI */}
      <section id="indian" className="mx-auto max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
          variants={stagger}
        >
          <motion.div variants={fadeUp} className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary-ink">
              Why Thali AI
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-balance sm:text-4xl">
              Built for Indian plates.
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base">
              Most trackers think in cups, ounces and packaged servings. Thali AI
              starts from a thali — mixed dishes, shared portions, ghee, and the
              names you actually use.
            </p>
          </motion.div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <motion.article
                key={feature.title}
                variants={fadeUp}
                className="clay p-5"
              >
                <span
                  className={cn(
                    "grid size-10 place-items-center rounded-2xl text-clay-cocoa",
                    feature.tint,
                  )}
                >
                  <feature.icon className="size-5" />
                </span>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-extrabold">
                    {feature.title}
                  </h3>
                  {feature.title === COMING_SOON_FEATURE ? <ComingSoon /> : null}
                </div>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                  {feature.body}
                </p>
              </motion.article>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Scan result showcase */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="clay-lg overflow-hidden p-6 sm:p-8">
          <div className="grid items-center gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary-ink">
                No blind totals
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold text-balance">
                Every dish, its own line.
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Each dish gets its own calories, macros and confidence score.
                Fix an estimate with a chip, change the portion, add what the
                camera missed — then save it to your day.
              </p>

              <div className="mt-5 space-y-3">
                {[
                  "Calories, protein, carbs, fat and fibre for every dish",
                  "A confidence label and reference checks on unusual estimates",
                  "Add, remove or edit any dish before you save",
                ].map((point) => (
                  <p key={point} className="flex items-start gap-2 text-sm font-semibold">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    {point}
                  </p>
                ))}
              </div>

              <p className="mt-5 rounded-2xl bg-muted/70 p-3 text-[11px] leading-5 text-muted-foreground">
                Estimates only. Oil, ghee and portion size change real values.
                Not medical advice.
              </p>
            </div>

            <div className="clay bg-card p-5">
              <div className="flex items-center justify-between">
                <p className="font-display text-lg font-extrabold">Thali result</p>
                <span className="clay-pill bg-clay-mint px-2.5 py-1 text-[10px] font-bold text-clay-cocoa">
                  High confidence
                </span>
              </div>

              <div className="mt-4 space-y-2">
                {[
                  { name: "Dal tadka", unit: "1 katori · 180 g", kcal: 182, flag: false },
                  { name: "Paneer butter masala", unit: "1 katori · 160 g", kcal: 246, flag: true },
                  { name: "Roti", unit: "2 roti · 80 g", kcal: 208, flag: false },
                  { name: "Jeera rice", unit: "1 plate · 150 g", kcal: 231, flag: false },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-muted/55 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-bold">{item.name}</p>
                      <p className="text-[10px] font-semibold text-muted-foreground">
                        {item.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.flag ? (
                        <span className="clay-pill bg-clay-rose px-2 py-0.5 text-[9px] font-bold text-clay-cocoa">
                          Check
                        </span>
                      ) : null}
                      <span className="text-xs font-extrabold">{item.kcal}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between rounded-2xl bg-clay-butter/70 px-3 py-2.5">
                <span className="text-xs font-bold text-clay-cocoa">Total</span>
                <span className="font-display text-base font-extrabold text-clay-cocoa">
                  867 kcal
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {["Less oil", "Bigger katori", "Add curd", "Remove item"].map(
                  (chip) => (
                    <span
                      key={chip}
                      className="clay-pill bg-card px-2.5 py-1 text-[10px] font-bold text-foreground shadow-[var(--clay-shadow-sm)]"
                    >
                      + {chip}
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Diet filter */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid items-start gap-8 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary-ink">
              Diet filters that mean something
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-balance">
              Your diet shapes every scan.
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Choose a diet in onboarding and every scan is checked against it.
              Anything that looks off is flagged so you can keep it or remove
              it — you always decide. Change your diet any time without losing
              your history.
            </p>
            <div className="mt-5 flex items-center gap-2 rounded-2xl bg-muted/70 p-4 text-xs leading-5 text-muted-foreground">
              <Lock className="size-4 shrink-0 text-primary" />
              Jain mode also flags onion, garlic and root vegetables, not just
              meat.
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {DIETS.map((diet) => (
              <div key={diet.label} className="clay flex items-start gap-3 p-4">
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-2xl text-lg",
                    diet.tint,
                  )}
                  aria-hidden
                >
                  {diet.emoji}
                </span>
                <div>
                  <p className="font-display text-base font-extrabold">
                    {diet.label}
                  </p>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {diet.body}
                  </p>
                </div>
              </div>
            ))}
            <div className="clay flex items-start gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-clay-butter text-lg">
                🇮🇳
              </span>
              <div>
                <p className="font-display text-base font-extrabold">Indian</p>
                <p className="text-xs leading-5 text-muted-foreground">
                  Hinglish aliases, regional names, INR pricing.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-6xl scroll-mt-28 px-4 py-16 sm:px-6">
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary-ink">
            Simple, in rupees
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-balance sm:text-4xl">
            Start free. Go Pro when scans are your habit.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
            Manual logging is free forever. AI scanning is free three times a
            day; Pro will remove the limit. Yearly is the default and saves 37%.
            Pro is coming soon — pricing is shown for launch.
          </p>
        </div>

        <div className="mx-auto mt-7 flex w-fit items-center gap-1 rounded-full bg-[var(--clay-inset-bg)] p-1 shadow-[var(--clay-shadow-inset)]">
          {(["annual", "monthly"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setBilling(option)}
              aria-pressed={billing === option}
              className={cn(
                "clay-pill px-4 py-2 text-xs font-bold transition-all",
                billing === option
                  ? "bg-primary text-primary-foreground shadow-[var(--clay-shadow-sm)]"
                  : "text-muted-foreground",
              )}
            >
              {option === "annual" ? "Yearly · save 37%" : "Monthly"}
            </button>
          ))}
        </div>

        <div className="mx-auto mt-8 grid max-w-4xl gap-5 md:grid-cols-2">
          <div className="clay p-7">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Free
            </p>
            <p className="mt-2 font-display text-4xl font-extrabold">₹0</p>
            <p className="mt-1 text-xs font-semibold text-muted-foreground">
              Forever · no card
            </p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {[
                { label: "Three AI photo scans per day", soon: false },
                { label: "Unlimited manual logging", soon: false },
                { label: "300+ Indian dishes, Hinglish search", soon: true },
                { label: "Veg, vegan and Jain filters", soon: false },
                { label: "Weight log and 7-day view", soon: false },
              ].map((item) => (
                <li key={item.label} className="flex flex-wrap items-center gap-2">
                  <Check className="size-4 shrink-0 text-primary" />
                  <span className="flex-1">{item.label}</span>
                  {item.soon ? <ComingSoon /> : null}
                </li>
              ))}
            </ul>
            <Button asChild variant="secondary" className="mt-6 w-full">
              <Link to={appHref}>Start free</Link>
            </Button>
          </div>

          <div className="clay-lg relative overflow-hidden p-7">
            <div className="absolute right-5 top-5 rounded-full bg-clay-saffron px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-clay-cocoa">
              Coming soon
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Thali Pro
            </p>
            <p className="mt-2 font-display text-4xl font-extrabold">
              {price}
              <span className="text-base font-bold text-muted-foreground">
                {period}
              </span>
            </p>
            <p className="mt-1 text-xs font-semibold text-muted-foreground">
              {billing === "annual"
                ? "≈ ₹125/month · billed yearly"
                : "Billed monthly · switch to yearly to save"}
            </p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {[
                { label: "Unlimited AI photo scans", soon: false },
                { label: "Voice and Hinglish logging", soon: true },
                { label: "Saved thalis and favourite meals", soon: false },
                { label: "30-day charts and weekly summary", soon: true },
                { label: "Data export and priority support", soon: false },
              ].map((item) => (
                <li key={item.label} className="flex flex-wrap items-center gap-2">
                  <Check className="size-4 shrink-0 text-primary" />
                  <span className="flex-1">{item.label}</span>
                  {item.soon ? <ComingSoon /> : null}
                </li>
              ))}
            </ul>
            <Button asChild className="mt-6 w-full">
              <Link to={appHref}>
                Get early access
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <p className="mt-3 text-center text-[10px] leading-4 text-muted-foreground">
              Pro is coming soon. Planned 3-day free trial, then {price}
              {period}, billed in Google Play. Billing is not live yet.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-28 px-4 py-14 sm:px-6">
        <h2 className="text-center font-display text-3xl font-extrabold sm:text-4xl">
          Questions, answered
        </h2>
        <div className="mt-7 space-y-3">
          {FAQS.map((faq) => (
            <details key={faq.q} className="clay group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-display text-base font-bold">
                {faq.q}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="clay-lg relative overflow-hidden px-6 py-12 text-center sm:px-12">
          <div
            className="clay-blob -left-14 -top-14 hidden size-36 bg-clay-mint sm:block"
            aria-hidden
          />
          <div
            className="clay-blob -bottom-16 -right-10 hidden size-40 bg-clay-rose sm:block"
            aria-hidden
          />
          <div className="relative">
            <span className="clay-pill inline-flex items-center gap-2 bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground shadow-[var(--clay-shadow-sm)]">
              <Smartphone className="size-3.5" /> Android-first · easy on low-end phones
            </span>
            <h2 className="mx-auto mt-4 max-w-2xl font-display text-4xl font-extrabold text-balance sm:text-5xl">
              Your thali, decoded.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              Three free scans a day, manual logging forever, and a plan that
              fits the food you already eat.
            </p>
            <Button asChild size="lg" className="mt-6">
              <Link to={appHref}>
                {ctaLabel}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <p className="mt-3 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <Mail className="size-3.5" /> Email code sign-in · 10 seconds
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="px-4 pb-8 sm:px-6">
        <div className="clay mx-auto max-w-6xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-sm">
              <Link to="/" className="flex items-center gap-2.5">
                <BrandMark className="size-9" />
                <span className="font-display text-lg font-extrabold">
                  Thali AI
                </span>
              </Link>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                AI calorie tracking for Indian food. Photograph a meal, read it
                in katori and roti, and keep the numbers that matter — without
                turning dinner into a spreadsheet.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm font-semibold">
              <a href="#how" className="text-muted-foreground hover:text-foreground">
                How it works
              </a>
              <a href="#indian" className="text-muted-foreground hover:text-foreground">
                Why Thali AI
              </a>
              <a href="#pricing" className="text-muted-foreground hover:text-foreground">
                Pricing
              </a>
              <a href="#faq" className="text-muted-foreground hover:text-foreground">
                FAQ
              </a>
              <Link to="/auth" className="text-muted-foreground hover:text-foreground">
                Sign in
              </Link>
              <Link to="/today" className="text-muted-foreground hover:text-foreground">
                Open app
              </Link>
            </div>
          </div>

          <div className="clay-divider mt-6" />

          <div className="mt-5 space-y-2 text-[11px] leading-5 text-muted-foreground">
            <p>
              <strong className="font-bold text-foreground">Disclaimer:</strong>{" "}
              Thali AI provides nutrition estimates for general wellness only. It
              is not medical advice, diagnosis or treatment. Always consult a
              qualified professional for medical or dietary decisions.
            </p>
            <p>
              Photos are deleted after analysis by default; consent and data
              rights follow India’s DPDP Act. Prices shown in INR, inclusive of
              applicable taxes.
            </p>
            <p className="font-semibold">
              © {new Date().getFullYear()} Thali AI · Estimates, not advice.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
