# Thali AI

**AI calorie tracking for Indian food.** Photograph a thali and get calories and
macros per dish, measured in katori, roti, ladle and plate — with Indian
diets, Hinglish input and INR pricing.

This repository currently contains **Phases 1 to 5** of the seven-phase build, plus the **Capacitor Android APK** pipeline (GitHub Actions) and a **Cloudflare Workers** web preview.

---

## What this build is (and the stack adaptation)

The product brief targets React Native + Expo + Supabase. This environment runs
a web app (Vite + React 19 + Convex), so Phase 1 is delivered as a
**mobile-first web implementation** of the same product:

| Brief | Implemented here | Why |
| --- | --- | --- |
| React Native + Expo Router | React 19 + Vite + React Router 7 | The runtime serves a web bundle; no native build step |
| Supabase Auth/Postgres/RLS | Convex Auth + Convex DB + function-level access control | Convex is the managed backend in this environment |
| Supabase Edge Function (`analyze-meal`) | Convex action in `src/convex/analyzeMeal.ts` | Same guarantee: the Gemini key lives server-side only |
| RevenueCat SDK | RevenueCat integration + server entitlement mirror (Phase 6) | Play Store billing needs the native shell |
| Native app build | Capacitor 7 (`android/`) + GitHub Actions debug APK CI live; signed AAB in Phase 7 | Capacitor wraps the same `dist/` web bundle, so there is no separate native codebase |
| Web preview | Cloudflare Workers Static Assets (`wrangler.jsonc`) | Serves the Vite SPA cleanly via `not_found_handling: "single-page-application"` |

Everything product-facing — flows, data model, AI pipeline, India-specific
rules, Claymorphism design — carries over. Phases 6–7 finish monetisation and store release on this foundation.

**Claymorphism theme:** plush rounded surfaces (`.clay`, `.clay-lg`,
`.clay-inset`, `.clay-pill`, `.clay-press`), matte peach and saffron pigments,
one soft shadow per card (cheaper on low-end Android), warm peach-cream light
and deep cocoa dark modes, display type in Baloo 2 and body in Nunito Sans. All
tokens live in `src/index.css`.

---

## Phase 1 — foundation (delivered)

- **Claymorphism design system** — peach and saffron palettes for light and
  dark, clay surfaces, press feedback, brand utilities, typography tokens.
- **Marketing landing page** — hero with live-looking thali result, India-specific
  features, diet filters, INR pricing (monthly/yearly + 3-day trial), FAQ,
  compliance disclaimer. Logged-in visitors see “Open app”.
- **Auth** — email OTP sign-in (`/auth`), guest sign-in for testing, Claymorphism
  form, loading and error states, same-origin `returnTo` handling.
- **Navigation shell** — desktop rail, mobile header, mobile bottom nav, theme
  toggle, route-level auth guards via `RequireAuth`.
- **App screens** — Today (plan + date strip + empty meals + roadmap), Scan
  (pipeline preview + camera rationale), Progress (weight/streak/chart empty
  states), Settings (profile name, theme, photo-retention opt-in, DPDP consent
  record, roadmap). Later-phase actions are labelled, not fake.
- **Backend schema** — all ten product tables with indices and typed validators:
  `profiles`, `goals`, `meals`, `meal_items`, `food_reference`, `favorites`,
  `weight_logs`, `scans_usage`, `scan_cache`, `subscriptions_cache`.
- **Access control** — Convex equivalent of RLS: no function accepts a
  `userId`; every read/write resolves the session user and asserts ownership
  (`src/convex/lib/access.ts`).
- **Profile provisioning** — idempotent profile creation, display-name update,
  preference update, versioned DPDP consent recording.

## Phase 2 — onboarding, plan and dashboard (delivered)

- **Goal-shaped onboarding** (`/onboarding`) — goal, sex and age, height and
  weight (metric default, imperial toggle), target weight (weight loss only),
  activity level, diet type, pace, and the plan reveal. The flow is 8 steps for
  weight loss, 7 when building muscle and 6 for maintenance; the header total is
  fixed from the first answer. Progress bar, back button and one save per step.
- **Body sanity guard** — weight must sit between 35 and 300 kg, height between
  120 and 230 cm, and BMI between 15 and 60. Anything outside gets “That looks
  unusual. Did you enter it in the right unit?” with a one-tap unit switch. BMI
  15–17 and 45–60 need an explicit “Yes, that’s right” before continuing.
- **Units** — everything is stored in metric (kg, cm). Imperial only changes the
  fields you see, and switching back returns exactly the values already entered.
- **Resume** — every step writes to `profiles` with `onboarding_step`; reopening
  the wizard returns to the last saved step and rehydrates answers.
- **Calorie engine** (`src/lib/nutrition.ts`) — pure Mifflin–St Jeor BMR ×
  activity multiplier × goal adjustment. Protein defaults of 1.0 g/kg for
  maintenance, 1.6 g/kg when building muscle and 1.2 g/kg for weight loss, with
  diet-specific plant-protein guidance in the plan note. Fat is 25% of calories,
  carbs fill the remainder, and fibre sits at 14 g per 1,000 kcal.
- **Safety guardrails** — 18+ requirement, 1,200 kcal floor for women and
  1,500 for men (also for unspecified sex), a 0.75 kg/week loss cap, and target
  BMI below 18.5 rejected. The plan screen tells the user when the floor was
  applied, and every screen uses encouraging language.
- **Build muscle** — no target-weight step; pace is “Lean gain” (0.25 kg/week,
  about +275 kcal, default) or “Faster” (0.4 kg/week, about +440 kcal, the
  maximum). Protein stays at 1.6 g/kg and a target weight is optional in
  Settings only.
- **Session-scoped persistence** — `goals.save` recomputes server-side from raw
  inputs, stores a versioned goal row, deactivates the previous active plan and
  marks onboarding complete. `goals.recalculate` powers Settings edits. No
  mutation accepts a `userId`.
- **App gate** — `RequireOnboarding` redirects incomplete accounts to
  `/onboarding` before Today, Scan, Progress or Settings render.
- **Dashboard wiring** — Today shows the real calorie target, protein/carbs/fat
  targets, goal, diet, target weight and fibre. Phase 3 filled the ring with
  real meals.
- **Settings → Units & diet** — goal, diet, activity, pace, units, target
  weight and your body (sex, age, height, weight — unit-aware) are editable.
  Recalculate re-derives the plan from those values, with the same sanity guard
  enforced server-side in `goals.recalculate`.
- **Tests** — the calorie engine has unit tests for representative female/male
  profiles, the calorie floor, maintenance, muscle gain, the per-goal protein
  defaults, under-18 blocking, unsafe target BMI, wrong-direction targets,
  missing targets and the pace cap (`bun test`).

## Phase 3 — scan, AI pipeline and result screen (delivered)

- **Capture** (`/scan`) — `input type=file accept=image/* capture=environment`
  for the camera, a gallery fallback, cooking-context chips (home-cooked,
  restaurant, street food) and today's remaining free scans.
- **On-device prep** (`src/lib/image.ts`) — longest side 1024 px, JPEG quality
  0.8, canvas re-encode (which drops EXIF, including GPS), then SHA-256 of the
  compressed bytes. Nothing uploads until the user taps Analyze.
- **`analyze-meal`** (`src/convex/analyzeMeal.ts`) — a Convex action that:
  - derives the user from the session and the diet type from the profile (there
    is no `userId` argument),
  - calls Gemini with the verbatim Indian-dietitian system instruction, the
    cooking context and a diet-specific restriction, 25 s timeout, exactly one
    retry on timeout or 5xx, `responseMimeType: application/json`,
  - validates the reply with zod, clamps items (5–2,000 kcal, 1–2,000 g,
    confidence 0–1), drops nameless rows and caps a plate at 20 dishes,
  - retries malformed JSON once internally, then returns a retry-able typed
    error instead of crashing,
  - treats any text inside the photo as data (the instruction to ignore it is in
    the prompt; strings are sanitised before they reach the UI or database),
  - keeps the image in memory and stores it only when photo retention is on.
- **Free quota** (`src/lib/quota.ts`) — three *successful* scans per IST day.
  Failed, cached and needs-clarification results never consume quota; Pro
  bypasses it. `scans_usage` logs status, model, tokens, latency and an
  estimated USD cost per scan. The day boundary is fixed at UTC+05:30 and
  resets at midnight IST.
- **Cache** — `scan_cache` is keyed on `image hash : diet : context`, so the same
  photo re-analysed for the same diet is free and instant.
- **Reference checks** (`src/lib/reference-check.ts`) — matches an item name
  against `food_reference` names and Hinglish aliases (exact, then contained
  alias), scales the single-serving `kcal_range` midpoint by `grams / default_portion.grams`
  (falling back to per-100g calories), and flags anything more than 35% away.
  `scripts/import-reference.ts` validates an external CSV and refuses any row without a `source`.
- **`MOCK_AI`** — set to `true` and the action returns a realistic fixed thali
  (through the same parse → clamp → reference pipeline) without calling Gemini;
  mock scans skip `scans_usage` and `scan_cache` so demo tests never burn real
  daily quota or mask live scans.
- **Result screen** (`src/components/scan/scan-result.tsx`) — per-dish cards with
  portion steppers in the native unit (0.5 katori, whole roti), macros that
  scale with the portion, High/Medium/Check confidence labels, reference notes,
  inline **Quick adjust** chips (`Less oil`, `Extra ghee`, `Bigger katori`,
  `Smaller katori`) inside whichever dish card is tapped, plus `Add curd`,
  `Add item`, item removal, and per-item value editing. All chip maths lives in
  `src/lib/meal-adjustments.ts`.
- **Saving** — meal type selector, then `meals.save`. Totals are recomputed on
  the server, the date key is IST, and `client_id` makes retries idempotent.
- **Daily log** — Today reads `meals.forToday`: the ring, macro bars, per-meal
  cards and item list are real, each meal can be deleted, and the empty state
  invites a scan.
- **Offline** — one scan can be parked in `localStorage` (`src/lib/scan-queue.ts`)
  and retried from the scan screen or automatically when the browser comes back
  online.
- **Rate limit** — 30 analyses per rolling hour on top of the daily quota (also
  applies to Pro), logged from `scans_usage`.
- **Tests** — 129 unit tests across eleven files: nutrition (including the new
  body sanity band and lean-gain numbers), unit round trips, goal-shaped step
  lists, the diet keyword filter, scan parsing/clamping, portion and chip maths,
  quota/IST boundaries and the hourly guard, global AI budget and env pricing,
  admin access rules, reference checks, and the Gemini client with fetch fully
  mocked (success, 5xx/429 fallback, 4xx no-retry, timeout, empty reply,
  truncation retry, two-parts error, missing key).

### Scan hardening — abuse, spend and reliability

- **Guests scan gate (`REQUIRE_EMAIL_FOR_SCANS`).** Production deployments can
  require an email account (`users.isAnonymous` is false and an email exists) by
  setting `REQUIRE_EMAIL_FOR_SCANS=true` in Convex (`status: "account_required"`).
  By default, guest scanning is temporarily unlocked for quick APK testing.
- **Global daily ceiling.** `GLOBAL_DAILY_SCAN_CAP` (default **200**) bounds
  model calls for the whole deployment, counted per IST day from `scans_usage`.
  When it is reached the action returns `status: "budget_reached"` with a
  friendly message and manual logging is unaffected. `0` switches AI scanning
  off entirely — useful in an emergency. Per-user limits are unchanged.
- **Fallback model.** `GEMINI_FALLBACK_MODEL`, when set, gets exactly one retry
  after a timeout, 429 or 5xx from the primary. Without it the same model is
  retried once, as before. `scans_usage.model` records the model that actually
  served the scan and `scans_usage.used_fallback` marks fallback use.
- **Truncation.** A reply that ends on the token ceiling (`finishReason:
  MAX_TOKENS`) is retried once with a 16,384-token budget; if it is still cut
  off the user gets a `TRUNCATED` error asking them to scan the plate in two
  parts instead of a silent half-thali.
- **Real cost.** Each scan stores prompt tokens, output tokens and the serving
  model, and the cost comes from `PRICE_IN_PER_M` / `PRICE_OUT_PER_M` rather
  than hardcoded numbers. Character-based estimates are only a fallback when the
  provider reports no usage.
- **Admin view.** `/admin` shows the global budget, cost per scan, cost per day
  for the last 7 days, and the most recent scans (model, status, tokens, cost,
  latency — no user identities). Access is server-side: `users.role === "admin"`
  or an email in `ADMIN_EMAILS`. With neither, nobody is an admin and the page
  says so.

### Account flow, units and diet (hardening session)

- **Email first.** Production `/auth` offers email-code sign-in only; the guest
  button appears only with `VITE_ALLOW_GUEST=true` and is labelled as dev. New
  accounts go sign-in → onboarding → Today (`RequireOnboarding` enforces it).
- **Metric by default.** `profiles.unit_system` defaults to `metric`. Onboarding
  and Settings read it, show the unit in every field label and convert only for
  display: switching metric → imperial → metric returns the same stored values
  (`src/lib/units.ts`).
- **Sanity guard everywhere.** 35–300 kg, 120–230 cm, BMI 15–60, enforced in
  onboarding, in `goals.recalculate` and in `calculatePlan`. Hard blocks show the
  unit question plus a one-tap unit switch; BMI 15–17 and 45–60 are a soft
  confirm. A rejected 34 kg / 170 cm profile never reaches a plan.
- **Build muscle** — 7-step flow with no target weight, lean gain by default
  (0.25 kg/week, +275 kcal) and a capped faster option (0.4 kg/week, +440 kcal),
  protein 1.6 g/kg. The 0.5 kg/week gain option is gone; Settings still accepts
  an optional target.
- **Diet post-filter** (`src/lib/diet-filter.ts`) — after the model replies, item
  names and local names are checked against keyword lists for vegetarian, vegan,
  Jain and eggetarian accounts (meat, fish, egg, dairy and Jain root vegetables).
  A match shows “This looks non-vegetarian, keep or remove?” with Keep/Remove.
  The prompt still asks the model to respect the diet, but nothing claims a diet
  is “enforced”: landing, auth and onboarding copy now say items are *flagged*.
- **Consent gate** — the scan action returns `status: "consent_required"` until
  `profiles.consent_version` matches `CONSENT_VERSION` (`src/lib/consent.ts`,
  now `2026-10-dpdp-v2`). The notice names Google Gemini as the third-party AI
  processor and says photos are deleted after analysis unless retention is on.
  The scan screen shows the notice with an “I understand & agree” button, and
  Settings re-asks accounts that agreed to the older text.

## Phase 4 — catalogue, text/voice logging and favourites (delivered)

- **Indian food catalogue** — **303 dishes** in `src/lib/food-seed.ts`,
  imported into `food_reference` by the idempotent `foods:seed` internal
  mutation (`bunx convex run foods:seed`). Every row carries per-100 g energy
  and macros, a default katori/roti/plate portion, Hinglish and regional
  aliases, a plausible kcal band and a `source` label. Clients cannot write
  reference data: the only mutation that touches the table is internal.
- **Honest numbers** — the values are **hand-written, rounded estimates**.
  They were not extracted from IFCT 2017 (NIN), USDA FoodData Central or any
  other dataset and have not been verified against them; those sources and
  ordinary Indian recipe figures only informed the general shape. They are not
  lab measurements of any one kitchen — oil, portion and recipe variance move
  real calories a lot — so every row stores that caveat as its `source` and the
  UI calls them estimates. Reference checks run against these same estimates:
  a matched dish more than 35% away from its band is flagged "Check", which
  means "check the number", not "this is authoritative".
- **Hinglish text logging** (`/log`, `src/lib/text-log.ts`) — one deterministic
  parser, no AI call. It splits on commas, `aur`, `and`, `+` and newlines,
  reads digits, fractions (`1/2`) and Hinglish numerals (`ek`, `do`, `dedh`,
  `dhai`, `sawa`, `aadha`), reads unit words (`katori`, `roti`, `plate`,
  `glass`, `piece`, …) and matches a dish name or alias (exact first, then the
  longest contained alias, so "dal makhani" wins over "dal").
- **No silent losses** — a segment that matches nothing is returned as
  unmatched and shown in the UI, where the user can add it by hand instead of
  silently losing food from the diary.
- **Voice** — the Web Speech API (`en-IN`) fills the same parser and text box,
  so a sentence spoken once can still be corrected before saving. Browsers
  without speech input fall back to typing with no error state.
- **Manual quick add** — dish name + calories for anything the catalogue does
  not know; stored with source `manual` and editable portion maths.
- **Favourites** (`src/convex/favorites.ts`) — save the current plate as a
  named thali (“Sunday lunch”); `favorites.log` writes the meal and bumps its
  use count in one mutation. Saving the same name replaces the snapshot rather
  than piling up near-duplicates. Remove is ownership-checked.
- **Diet flags carry over** — text and catalogue plates run through the same
  vegetarian/vegan/Jain/eggetarian keyword post-filter as scans, showing the
  matched word instead of silently deleting a dish.
- **Free and unlimited** — text, voice, manual and favourite logging never call
  Gemini and never touch the scan quota or the hourly rate limit.
- **Tests** — the suite grew to **151 tests across thirteen files**, adding
  catalogue integrity (row count, unique slugs, compulsory source, plausible
  macros, real portion units) and parser coverage (Hinglish numerals,
  fractions, unit conversion, alias matching, unmatched dishes, clamping).

### Not yet

The RevenueCat/INR paywall and analytics (Phase 6), account export/deletion and
signed Play Store AAB release checklist (Phase 7). The free-scan limit still ends
in a friendly message rather than a paywall, by design.

---

## Phase 5 — progress, weight logs, streaks and reminders (delivered)

- **Progress engine** (`src/lib/progress.ts`) — pure IST-aligned helpers with
  unit tests in `src/lib/progress.test.ts`:
  - `summarizeCaloriesWindow` — builds dense 7-day / 30-day calorie & macro
    series and averages across logged days only.
  - `computeStreaks` — counts consecutive IST logging days (kept alive through
    yesterday before today's first meal) plus best streak.
  - `summarizeWeightTrend` — chronological weigh-in series, net change, and
    delta from `target_weight_kg`.
- **Convex backend** (`src/convex/progress.ts`, `src/convex/profiles.ts`) —
  session-scoped `progress.summary` query, `progress.logWeight` mutation
  (validates `35–300 kg`, upserts one row per IST date in `weight_logs`, and
  syncs today's `profiles.weight_kg`), `progress.removeWeight` (ownership-checked
  via `getOwnedDoc`), and reminder preferences stored on `profiles`.
- **Charts & weigh-in UI** (`src/pages/app/Progress.tsx`) — top stat cards
  (current/best streak, latest weight & delta, 7/30-day average kcal), interactive
  7-day / 30-day Recharts `BarChart` with target reference line and average macro
  pills, Recharts `LineChart` weight trend with goal line, unit-aware (`kg`/`lb`)
  quick weigh-in form, and recent weigh-ins list with delete.
- **Opt-in local reminders** (`src/lib/reminders.ts`) — uses
  `@capacitor/local-notifications` (`POST_NOTIFICATIONS` declared in
  `AndroidManifest.xml`) to schedule repeating daily or weekly (Sunday)
  reminders at 8:00 AM or 8:00 PM on native Android, while saving preferences
  gracefully on web browsers.

---

## Mobile APK & Web Preview

### Capacitor Android & GitHub Actions APK CI

- **Config & native shell:** `capacitor.config.ts` (`appId: "com.thaliai.app"`,
  `appName: "Thali AI"`, `webDir: "dist"`), `android/` project (`compileSdk 35`,
  `targetSdk 35`, `CAMERA` and `POST_NOTIFICATIONS` permissions).
- **Native UX:**
  - `Capacitor.isNativePlatform()` routes `/` straight to `/today` (and `/auth`
    when signed out), hides `"← Back to home"`, and docks the mobile bottom nav.
  - `src/components/native-back-handler.tsx` (`@capacitor/app`) intercepts
    Android's hardware Back button and edge-swipe gestures to close dialogs,
    step back in onboarding/history, return to `/today` from secondary tabs, and
    minimize only from `/today` or `/auth`.
- **Cloud APK build:** `.github/workflows/android-apk.yml` runs on pushes to
  `main` or manual `workflow_dispatch`: installs npm dependencies (`npm ci`),
  deploys Convex + generates `src/convex/_generated/` (`npx convex deploy`),
  seeds `foods:seed`, builds `dist/` (`npm run build`), syncs Capacitor, compiles
  `app-debug.apk` with Gradle, and uploads the **`thali-ai-debug-apk`** artifact.
- **Required GitHub Settings (`Settings → Secrets and variables → Actions`):**
  - Secret: `CONVEX_DEPLOY_KEY` (needs `deployment:deploy` and `deployment:functions:runInternalMutations`)
  - Variables: `VITE_CONVEX_URL` (`https://<deployment>.convex.cloud`), `VITE_ALLOW_GUEST` (`true` for dev testing, `false` for email-only)

### Standalone Convex & Resend Email OTP

When deploying outside Freebuff on a standalone Convex project:
- `src/convex/auth/emailOtp.ts` sends 6-digit verification codes using native
  `fetch` via **Resend** when `RESEND_API_KEY` is set (with optional
  `RESEND_FROM_EMAIL`, defaulting to `Thali AI <onboarding@resend.dev>`), falling
  back to `VLY_INTEGRATION_KEY` if present.
- Required Convex **Environment Variables** (set in Convex Dashboard, never in git):
  - `JWT_PRIVATE_KEY` and `JWKS` (RS256 keypair for `@convex-dev/auth`)
  - `SITE_URL` (e.g. `https://localhost` for Capacitor Android)
  - `VLY_CONVEX_AUTH_ISSUER` (e.g. `https://freebuff.com`)
  - `GEMINI_API_KEY` (or `MOCK_AI=true` for demo scans)
  - `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (for email OTP)
  - `REQUIRE_EMAIL_FOR_SCANS` (`true` to restrict `/scan` to email accounts)

### Cloudflare Workers Web Preview

- Configured in `wrangler.jsonc` (`name: "thaliai"`, `assets.directory: "./dist"`,
  `not_found_handling: "single-page-application"`, observability & traces enabled).
- Deploy the built `dist/` bundle with `npx wrangler deploy`.

### Google sign-in note

Convex Auth is configured for **email OTP** and **anonymous guest** sign-in —
both work now. Google OAuth requires a Google Cloud OAuth client plus
`AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` on the Convex deployment and a provider
added to `src/convex/auth.ts`. Once those credentials exist, the button can be
wired in; no fake/disabled provider is shipped here.

---

## Run it

Dependencies are already installed and the Convex dev deployment is connected
through the Freebuff integration.

```bash
bun install                 # only if node_modules is missing
bun convex dev --once       # regenerate Convex types after schema/function edits
bun test                    # 151 unit tests (engine, units, diet, scan, quota, catalogue, parser, admin, Gemini)
bun tsc -b --noEmit         # typecheck the frontend + Convex functions
```

### Scan environment (Convex deployment only)

The Gemini key must never be a `VITE_` variable — it lives in the Convex
deployment environment and is read inside the action only.

```bash
bunx convex env set GEMINI_API_KEY <your-key>      # real scans
bunx convex env set GEMINI_MODEL gemini-3-flash-preview  # optional; this is the default
bunx convex env set GEMINI_FALLBACK_MODEL gemini-3.1-flash-lite  # optional second try
bunx convex env set GLOBAL_DAILY_SCAN_CAP 200       # optional; 200 by default, 0 = off
bunx convex env set PRICE_IN_PER_M 0.30             # USD per 1M prompt tokens
bunx convex env set PRICE_OUT_PER_M 2.50            # USD per 1M output tokens
bunx convex env set ADMIN_EMAILS founder@thali.ai    # comma separated; /admin access
bunx convex env set MOCK_AI true                    # demo thali, no API call
bunx convex env remove MOCK_AI                      # turn the mock off again
```

`PRICE_*` and `GLOBAL_DAILY_SCAN_CAP` have documented defaults, so they are only
needed when the real prices differ or you want a tighter budget. `/admin` is
empty for everyone until `ADMIN_EMAILS` is set (or one user row gets
`role: "admin"`).

`GLOBAL_DAILY_SCAN_CAP=0` is the fastest way to stop AI spend without a
deploy: scanning pauses, manual logging keeps working.

`GEMINI_API_KEY` is set on the dev deployment and `MOCK_AI` is off, so scans hit
the real model. The default model is `gemini-3-flash-preview`: `gemini-2.5-flash`
is retired for new keys (404), and the newest flash models returned 503 for image
input on this key. Requests disable thinking tokens and allow 8,192 output
tokens, because a 12-dish thali needs ~1,700 tokens and used to truncate at
2,048. Override with `GEMINI_MODEL` when Google's lineup changes. App-level
variables (`VITE_CONVEX_URL`, `CONVEX_DEPLOYMENT`, `CONVEX_SITE_URL`) stay in the
host-managed `.env`.

### Helper scripts

```bash
# Import/refresh the 303-dish catalogue (idempotent by slug)
bunx convex run foods:seed

# Validate a reference CSV before import (rejects any row without a source)
bun scripts/import-reference.ts path/to/reference.csv

# Score the vision pipeline against labelled photos (calls Gemini, no Convex)
GEMINI_API_KEY=... bun scripts/eval-scan.ts --dir photos --csv truth.csv
bun scripts/eval-scan.ts --dir photos --csv truth.csv --mock   # pipeline smoke test
```

`truth.csv` takes `filename,true_kcal` and an optional `true_dishes` column with
`|`-separated dish names:

```csv
filename,true_kcal,true_dishes
thali-01.jpg,880,roti|dal|paneer|rice
```

The script reuses the production prompt, parser and diet filter (bypassing
Convex, auth, quota, consent and cache), prints per-photo calories, error %,
item count and dish hits, then the mean absolute error % and the dish-name hit
rate across labelled dishes.

The dev server, HMR and Convex dev process are managed by the platform — do not
start or restart them from a terminal. Open the preview and navigate:

- `/` — landing page
- `/auth` — email code sign-in (guest only with `VITE_ALLOW_GUEST=true`)
- `/onboarding` — plan wizard, 6–8 steps depending on your goal
- `/today`, `/scan`, `/progress`, `/settings` — protected app shell
- `/admin` — scan usage, global budget and cost (admins only)
- `/dashboard` — redirects to `/today` for compatibility

Email codes are delivered by the platform's email integration; the code lives
for 15 minutes. New accounts go sign-in → onboarding → Today.

Guest sign-in is off by default. Set `VITE_ALLOW_GUEST=true` in the app's
environment (not Convex) to show a “Continue as guest (dev)” button; guests get
manual logging but never AI scans.

---

## Verify Phases 1–4

1. Landing page: toggle light/dark; check pricing, the “Coming soon” labels on
   Pro, voice, 30-day charts and the 300+ dish catalogue, and the FAQ.
2. `/auth` shows email-code sign-in only. With `VITE_ALLOW_GUEST=true` the dev
   guest button appears; signing in as a guest lands on `/onboarding`, and
   `/scan` shows the “Add your email” card instead of a camera.
3. Complete onboarding with: lose weight, female, 30, 165 cm, 68 kg, target 60,
   moderately active, vegetarian, steady. The plan should show **1,620 kcal**,
   129 g protein, 175 g carbs, 45 g fat and a 550 kcal deficit.
4. Refresh halfway through: answers and the current step persist. The back
   button saves the step you are leaving.
5. Try age 17 → friendly 18+ message, Continue disabled, no plan created.
6. Try a target of 46 kg at 165 cm → gentle BMI warning, no plan.
7. Enter 34 kg at 170 cm → “That looks unusual. Did you enter it in the right
   unit?” with a one-tap unit switch; Continue stays disabled. 50 kg at 170 cm
   shows a softer warning that needs “Yes, that’s right”.
8. Switch metric → imperial → metric on the body step: the same kg/cm values
   come back, and the labels read lb/ft in between.
9. Pick “Build muscle”: the flow drops the target-weight step (7 steps), pace
   offers Lean gain (default) and Faster, and the plan shows ~2,250 kcal and
   120 g protein for a 34-year-old man at 170 cm, 75 kg, mostly sitting.
10. Settings → Units & diet → edit age/sex/height/weight (in either unit) and
    Recalculate: the plan updates, and 34 kg is rejected server-side.
11. Finish onboarding → Today shows the real targets with 0 eaten. Open
    Settings → Units & diet → switch diet to vegan and recalculate: protein and
    calories update (a toast confirms) and Today reflects the new plan.
12. Settings → change display name → refresh: the greeting and avatar update.
13. Access control: `goals.active` takes no arguments (sending `userId` is
    rejected), and signed-out `goals.save` returns `UNAUTHENTICATED`. There is no
    API surface for reading another account’s goals.
14. Open `/scan` before consent → the DPDP notice names Google Gemini and photo
    deletion; nothing can be uploaded until “I understand & agree” is tapped.
    The server returns `consent_required` if the UI is bypassed.
15. Scan a photo on `/scan` → loading steps → result with five dishes, katori and
    roti portions and High/Medium confidence labels. Try each Fix-it chip on a
    selected dish: calories and macros move together.
16. Switch the diet to vegan and scan a thali containing paneer → the dish carries
    ““paneer” — This looks non-vegetarian, keep or remove?” with Keep/Remove
    buttons, and the item can be kept without losing the rest of the plate.
17. Set the portion of “Roti” from 2 to 3 → its calories, grams and macros scale,
    and the plate total updates live. Add curd, remove an item, edit a kcal value.
18. Choose lunch, save → you land on `/today` with the ring and macro bars filled,
    the meal listed with its dishes, and a delete button that works.
19. Scan the *same* photo again → the result is marked “Cached · no scan used” and
    the remaining counter does not move.
20. Burn the quota (three new photos) → the fourth shows the friendly limit
    message with the IST reset, and no paywall.
21. Take a photo of something that isn’t food, or a dark frame (with a real
    Gemini key) → “Let’s try that again”, and the counter does not move.
22. Turn off Wi-Fi, scan, then reconnect → the photo is queued on the device and
    “Retry upload” completes the scan.
23. Open `/log` and type `2 roti, 1 katori dal tadka, 1 katori chawal` → three
    dishes at 210 + 165 + 195 kcal, with 2 roti shown as 70 g. Save → Today
    shows the meal and the ring moves.
24. Type `ek plate chole bhature aur ek glass lassi` → both dishes parse, the
    plate unit converts to grams, and the totals update.
25. Type a dish the catalogue does not know → it appears as “not in the
    catalogue” (never dropped); add it with the manual name + kcal row.
26. Build a plate, name it “Sunday lunch”, tap **Save as usual**, then log it
    from the saved-thalis list → it lands in Today and the use count rises.
27. Open the food catalogue, search `paneer` → matching dishes list their
    default portion and kcal/100 g; tapping one adds it to the plate.

---

## Data model & access control

Schema: `src/convex/schema.ts`. Ten tables, every user-owned row carries
`userId: Id<"users">`.

```text
profiles            one per user: onboarding answers, pace, saved step, diet, units
goals               versioned plan snapshots (calories, macros, BMR, adjustment, pace)
meals               denormalised totals, date_key, client_id (offline queue)
meal_items          per-dish macros, portion units, confidence, flagged
food_reference      global Indian food DB (303 seeded estimates; per-100g, aliases, ranges, caveat source)
favorites           saved multi-item thalis (snapshot items)
weight_logs         one row per weigh-in, date_key
scans_usage         one row per AI scan: status, tokens, cost, latency
scan_cache          image-hash cache keyed by hash+diet+context
subscriptions_cache RevenueCat entitlement mirror for server-side gating
```

**Convex has no Postgres RLS, so RLS is replaced with function-level rules:**

1. `requireUserId(ctx)` resolves the caller with `getAuthUserId` — functions
   never accept a `userId` argument.
2. Reads always use an index scoped to `userId` (`by_userId`, `by_user_date`, …).
3. Mutations load the row, then `assertOwnedBy` checks `doc.userId === session`.
4. `food_reference` is read-only global data; writes belong to trusted seeds.
5. `hasActivePro(ctx, userId)` gates paid limits server-side in Phase 6.

`profiles.ensure` is idempotent and is called once per authenticated app load,
so a profile always exists before onboarding writes to it.

Onboarding writes partial answers with `profiles.saveOnboardingStep` (never a
`userId` argument). The final plan call, `goals.save`, recomputes the numbers
server-side rather than trusting a client-supplied calorie target, and
`goals.active`/`goals.recalculate` are likewise session-scoped.

---

## Project map

```text
src/
  convex/
    schema.ts            data model + validators
    profiles.ts          ensure/step saves/name/preferences/consent
    goals.ts             active plan, save (final onboarding), recalculate
    analyzeMeal.ts       analyze-meal action + today's quota query
    scanData.ts          internal queries/mutations for quota, cache, usage, refs
    meals.ts             forToday / save / remove (session-scoped)
    foods.ts             catalogue query + idempotent `foods:seed` import
    favorites.ts         saved thalis: list / save / remove / log
    progress.ts          7/30-day progress summary, weight logs (upsert/remove)
    lib/access.ts        auth + ownership helpers (RLS equivalent)
    lib/gemini.ts        Gemini client: prompt, timeout, retry, JSON mode
  lib/
    nutrition.ts         pure Mifflin–St Jeor + macro + safety engine
    scan.ts              scan contract, zod parsing, clamping, confidence
    meal-adjustments.ts  portion steps, scaling and every Fix-it chip
    quota.ts             IST day key, free-scan quota, cache keys
    reference-check.ts   name/alias matching, scaled kcal check + 35% flag
    image.ts             compress to 1024 px, strip EXIF, SHA-256
    scan-queue.ts        one-slot offline queue for photos
    meals.ts             meal slots, IST default slot, date labels
    onboarding.ts        step options, conversions, resume logic
    food-seed.ts         303 hand-written Indian dish estimates (per 100 g + portion + aliases)
    text-log.ts          Hinglish parser and catalogue → plate maths
    progress.ts          7/30-day calorie/macro aggregation, streaks, weight trends
    reminders.ts         Capacitor local notification scheduling (Android + web safe)
    *.test.ts            unit tests across fourteen files
  components/
    brand-mark.tsx       clay thali logo
    theme-toggle.tsx     light/dark
    native-back-handler.tsx  Android back button / gesture navigation
    app/app-shell.tsx    rail, mobile nav, docked bottom bar, header
    app/page-header.tsx  page headings
    onboarding/          choice cards + plan reveal
    scan/scan-result.tsx editable result: items, steppers, inline quick-adjust chips, save
    require-onboarding.tsx  onboarding gate
    ui/                  shadcn primitives, restyled for clay
  pages/
    Landing.tsx          marketing page (web only; skipped in native APK)
    Auth.tsx             email OTP + guest
    Onboarding.tsx       eight-step plan wizard
    app/Today.tsx        live plan, ring, macro bars, meal list, delete
    app/Scan.tsx         capture → analyze → result → save
    app/Log.tsx          text/voice/manual logging, catalogue, favourites
    app/Progress.tsx     7/30-day charts, streaks, weigh-in log, reminders
    app/Settings.tsx     profile, plan editor, privacy, account
  index.css              clay tokens, palettes, utilities
android/                 Capacitor Android project (Gradle, AndroidManifest)
.github/workflows/
  android-apk.yml        CI: deploy Convex, seed foods, build web, build debug APK
capacitor.config.ts      Capacitor appId/appName/webDir config
wrangler.jsonc           Cloudflare Workers Static Assets config
scripts/
  import-reference.ts    validates a food CSV; every row needs a source
  eval-scan.ts           per-photo + mean absolute error % against labels
```

Secrets are never placed behind `VITE_` names. `GEMINI_API_KEY`, `GEMINI_MODEL`,
`GEMINI_FALLBACK_MODEL`, `GLOBAL_DAILY_SCAN_CAP`, `PRICE_IN_PER_M`,
`PRICE_OUT_PER_M`, `ADMIN_EMAILS` and `MOCK_AI` are Convex deployment variables
(see “Scan environment” above);
app-level values stay in the host-managed `.env`.

---

## Phase roadmap

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Scaffold, clay theme, navigation, schema + access rules, auth | **Shipped** |
| 2 | 8-screen onboarding, Mifflin–St Jeor plan, macro split, home dashboard | **Shipped** |
| 3 | Camera scan, `analyze-meal` action, Gemini vision, quota/cache, result screen, meal log | **Shipped** |
| 4 | Manual/text/voice logging, 303-dish Indian food seed, Hinglish parser, favourites | **Shipped** |
| 5 | Weight log, 7/30-day charts, streaks, notifications | **Shipped** |
| 6 | RevenueCat paywall, free-scan limits, analytics | Next |
| 7 | Settings completion (export, delete account), signed Android AAB (iOS later), store checklist *(debug APK CI already live)* | In progress |

Each phase stops for review before the next one starts.

---

*Thali AI provides nutrition estimates for general wellness only. It is not
medical advice, diagnosis or treatment.*
