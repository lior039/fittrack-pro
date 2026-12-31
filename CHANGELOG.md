# CHANGELOG

All notable changes to FitTrack Pro. Dates are local project dates.

## [1.2.0] — 2026-12-31 — Fight Academy

### Added

- **Fight Academy** under Workouts (`#/workouts/fight`), Hebrew RTL: solo boxing and Muay Thai at
  home. 48 techniques, 150 drills, a 12-week plan (36 sessions), sessions of 15/20/30/45/60 min
  plus a 5-minute defense drill and 15-minute recovery.
- Central safety rules applied at selection and at playback: low and high kicks always blocked,
  middle kick only after four explicit confirmations, knee and check as slow shadow only, no
  partner contact; unknown ids are treated as unavailable.
- Session player on a monotonic clock: generated bells, Hebrew voice when the device has one,
  large captions, pause/resume countdown, skip, repeat, rest +30, end early, pain/dizziness stop.
  Reload restores an interrupted run without awarding time; saves are idempotent; one active run.
- Rotatable 3D technique viewer (three.js, lazy chunk, precached): 19 key-pose clips, 7 views,
  0.25–1× speed, key-pose stepping, orthodox/southpaw, bag and virtual opponent.
- Combo builder with live validation, three challenges (rhythm reports measured tap offset only),
  progress with history, delete and JSON export, recommendations from logged data only.
- Offline pack screen: verifies the precache against the build manifest and only says
  "ready offline" after a recorded cold start without network.
- Entry cards on the dashboard and the workouts screen.

### Changed

- IndexedDB version 2 → 3: adds stores `fightSessions` and `fightState`. Nothing renamed or
  deleted; existing data and backups stay compatible (backup covers the new stores).
- Dependency: `three@0.188.0`, `@types/three@0.188.0` (exact).

## [1.1.1] — 2026-12-05 — AI scanner fix, model discovery and iOS safe area

### Fixed — the scanner failed on every photo

- **Root cause:** the stored/default model was `gemini-2.0-flash`, which Google shut down on
  2026-06-01 (per the official deprecation table). Every request answered `404 NOT_FOUND`, and the
  client mapped all non-429/non-auth errors to a generic “check your connection” message — so a
  retired model looked like a network problem. The default is now `gemini-3.8-flash`, and any
  retired id found in stored settings is migrated on load, so existing data and keys are preserved.
- API key moved from the `?key=` query string to the `x-goog-api-key` header, so it cannot leak into
  URLs, history, proxies or copied diagnostics.
- Requests now abort after 45 s (LIST 20 s) and report a timeout instead of hanging forever.
- Responses are read once as text, so a non-JSON body (proxy/login page) is reported as an invalid
  reply rather than a network failure.

### Added

- **Test connection** in AI settings (scanner sheet and Settings): calls ListModels, then a real but
  tiny multimodal request with a generated 1×1 PNG, and shows the model, latency and the models the
  key can actually use.
- **Automatic model discovery:** on `404` the app lists the live catalogue and retries once with a
  supported model, then stores the model that answered.
- Specific Hebrew/English messages for HTTP 400, 401, 403, 404, 429, 500/503, network failure,
  timeout, safety block and unreadable replies, each with the provider message.
- Collapsible diagnostics (endpoint, model, HTTP status, duration, payload sizes, provider error
  code/message, online state, time) with copy support — never the key, never the photo.
- `scripts/test-gemini.mjs`: local check that reads the key from `GEMINI_API_KEY` only.
- 21 regression tests covering request shape, status mapping, timeouts, retired-model migration,
  model discovery and diagnostics redaction (129 tests total).

### Fixed — iPhone status bar

- `env(safe-area-inset-top)` can report 0 in iOS standalone builds. A startup probe publishes a
  usable `--app-safe-top` (24 px fallback), and an opaque scrim covers the translucent status bar so
  scrolling content never shows behind the clock.

## [1.1.0] — 2026-12-05 — Premium pass, coach, planner and data scale

### Added — coaching and planning

- Smart Coach card on the dashboard: up to four suggestions computed only from stored workouts,
  diary, recovery, weight, steps and the weekly plan. Missing values skip a rule; a new profile
  shows an empty state instead of invented advice.
- Weekly planner (`#/workouts/planner`): schedule one program per day, start it in one tap, remove
  it. Planned sessions also appear on the dashboard.
- Recovery screen (`#/progress/recovery`): sleep, energy, soreness, stress, water and rest day,
  a 0–100 readiness score from reported values only, plus a seven-day history.
- CSV export of workouts, diary, weight and steps (UTF-8 BOM so Excel opens Hebrew correctly).
- Dashboard customisation in Settings: hide sections, move them up/down, reset the order.

### Added — data

- Exercise library 109 → **200**: weighted pull-ups and dips, calisthenics, home/band work,
  dumbbells, machines/cables, boxing conditioning and core. Every entry has setup, execution,
  mistakes, safety and a difficulty.
- Food library 61 → **251**: Israeli staples (חלה, לבנה, גבינה לבנה, חומוס, סביח, שווארמה, חמין,
  ג׳חנון, חלווה…), more produce, dairy, nuts, drinks and composite dishes. Composite dishes are
  named "(הערכה)" and carry a household-estimate source.
- Barcode lookup through Open Food Facts, with local validation, a 12-second timeout, explicit
  not-found/error states, ODbL attribution and import as unverified.

### Added — scanner

- Optional meal description sent as context.
- Portion uncertainty range (`gramsLow`–`gramsHigh`) per item.
- Possible hidden oils/sauces/dressings shown per item.
- One-sentence plate summary from the model.
- Duplicate handling is now explicit: a toggle plus a count of skipped rows.

### Changed

- New interactive front/back muscle map filters the library; added a difficulty filter.
- Substitution suggestions on each exercise page (same primary muscle, then equipment).
- Dashboard rebuilt around ordered sections with a clearer calorie hero and coach card.
- Default Gemini model is the rolling `gemini-flash-latest` alias.
- Version 1.1.0.

### Fixed

- Dashboard section order could contain a duplicated key and log a React key warning.
- Settings normalisation now de-duplicates stored dashboard order.

### Tests

- 108 tests in 15 files (84 from 1.0 plus coach rules, recovery scoring, CSV escaping/sections,
  Open Food Facts parsing and failure paths, planner/recovery repositories, extended scan parsing,
  library scale/substitution checks).

### Known limitations

- No real iPhone/Android device test and no live Gemini request in this environment.
- Exercise illustrations are original text only; no anatomy artwork ships.
- Open Food Facts coverage varies by product; Israeli branded coverage is uneven.
- Free-tier Gemini quota is small; the app reports rate limits and falls back to manual entry.
- Not published: the GitHub Pages workflow is manual-only and requires the owner's account.


## [1.0.0] — 2026-12-04 — Stages 2–8 + AI food scanner

### Added — workouts

- Live workout logger: free sessions or sessions started from a program, automatic persistence,
  resume, pause, elapsed clock, per-set weight/reps/duration/distance, set types, notes, add/remove
  sets and exercises, explicit finish/discard confirmation.
- Timestamp-based rest timer with sound and vibration, respecting the automatic-rest setting.
- Previous-performance hints, Epley 1RM estimates, personal records (heaviest weight, estimated
  1RM, most reps, best volume, session count).
- Workout history with per-exercise set breakdown and deletion.
- Exercise library: 109 exercises with Hebrew/English names, aliases, primary/secondary muscles,
  equipment, level, location, setup, execution, common mistakes, safety notes and alternatives;
  search and muscle/equipment filters.
- 12 built-in programs (PPL, Upper/Lower, Full Body, beginner, home bodyweight, calisthenics,
  weighted calisthenics, dumbbell-only, boxing conditioning) with duplication into custom plans.
- Boxing round timer: presets, custom rounds/round/rest/prep, phase warnings, audio cues, drill
  list and saved boxing history.

### Added — nutrition

- Daily diary by meal with calorie and macro totals, editable portions, quick add, copy-yesterday
  and duplicate prevention.
- 61 built-in reference foods with per-100 g values, servings, Hebrew/English aliases, favourites
  and custom foods.
- Recipe builder with ingredient search and per-serving nutrition.
- Unknown nutrient values stay empty; totals are marked as a minimum when values are missing.
- Goal editing for calories, protein, carbs, fat, water, steps and target weight, plus goal type.

### Added — AI food scanner (optional)

- Camera/gallery capture, on-device downscale and metadata-stripping re-encode.
- Multi-food recognition with portion estimates, confidence and editable rows; explicit manual
  confirmation before anything is written to the diary.
- Nutrition-label reading that can be saved as a personal food.
- Modular provider layer with a manual default and an optional Gemini provider using the user's own
  key stored on device with explicit consent. No server, no shared key, no fabricated results.
- Clear error states for missing key, missing consent, network failure, rate limits and unreadable
  replies, with manual entry as fallback.

### Added — progress

- Body weight entry with trend chart, 7-day rolling average and 7/30-day change.
- Measurements (waist, chest, arm, thigh, body fat).
- Daily steps with weekly/monthly summaries and a best day.
- Manual activity log with intensity and an estimate clearly labelled as an estimate.
- Personal records overview, weekly sets per muscle, 30-day consistency and 7-day nutrition averages.

### Added — settings and data

- Units (metric/imperial), profile, rest-timer toggles, barcode note, AI provider settings.
- Full JSON backup export/import with validation and an explicit confirmation before replacing data.
- Delete-all-data action with confirmation.

### Changed

- IndexedDB schema v2 adds `active`, `routines`, `recipes`, `measurements`, `recovery`, `planner`
  and `photos` without touching v1 stores; dashboard now reads v2 nutrient entries as well as
  Stage 1 flat calorie fields.
- Hash router supports sub-routes (`#/workouts/active`, `#/nutrition/scan`, …).
- Both dictionaries were rewritten with identical keys (enforced by tests).

### Fixed

- Interval timer no longer reports a phantom rest phase after the final round.
- Food library seeding now fills in missing built-ins even if custom foods already exist.

### Tests

- 84 tests across 10 files: database schema and migrations, settings, dashboard aggregation, date
  helpers, i18n parity, training maths (volume, 1RM, PRs, muscle sets), nutrition (scaling, partial
  totals, duplicates, recipes, search), timers, AI parsing and guard rails, data integrity
  (exercises, foods, plans, drills), repository behaviour and backup round-trip.

### Known limitations

- Exercise library is 109 entries, not the originally planned 150.
- Built-in food values are USDA-based approximations, flagged as unverified.
- Barcode lookup is manual entry only (Safari lacks `BarcodeDetector`).
- No HealthKit/Google Fit import; steps are manual.
- No automatic step or activity import, no cloud sync.
- Not published; GitHub Pages deployment requires external authorization.
- Not tested on a physical iPhone/Android device in this environment.

## [0.1.0] — 2026-12-04 — Stage 1: Application foundation

### Added

- React 19 + TypeScript + Vite shell with dark/light premium theme (black/charcoal, neon green).
- Bottom navigation with hash routing and five tabs.
- Hebrew RTL default with complete English localization.
- Dashboard with real IndexedDB aggregates only.
- Typed IndexedDB layer (v1), settings persisted locally, 2,000 kcal default goal.
- PWA manifest, generated icons, Workbox service worker, install prompt and iOS guidance.
- Safe-area support, reduced-motion support.
- Unit tests for storage, dashboard aggregation, dates and dictionary parity.
