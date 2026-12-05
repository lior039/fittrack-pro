# AGENTS.md — FitTrack Pro

Project instructions for any agent working in this folder.

## Product

FitTrack Pro is a mobile-first fitness PWA: workouts, boxing timer, nutrition and progress.
Hebrew is the default language (full RTL); English is fully supported. Data lives only on the
device in IndexedDB. No backend, no accounts and no paid services.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (`@tailwindcss/vite`)
- IndexedDB via a small typed wrapper in `src/db` (no ORM dependency)
- PWA via `vite-plugin-pwa` (manifest + Workbox service worker built in `npm run build`)
- Tests: Vitest (+ `fake-indexeddb` for storage)
- Hash routing (`#/home`) so GitHub Pages needs no server rewrites

## Commands

```bash
npm install
npm run dev        # network + localhost
npm test           # unit tests
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production PWA build
npm run icons      # regenerate PNG icons from scripts/generate-icons.mjs
```

## Non-negotiable rules

1. **Work in stages.** Implement only the approved stage. Do not start the next stage early.
2. **Never break completed features.** Re-run tests and the production build before finishing.
3. **Never fabricate user data or statistics.** Every number on screen must come from IndexedDB
   or a user setting. Empty states show zeros/dashes, never sample results.
4. **Never claim untested behavior.** Report exactly which checks ran.
5. **Preserve user data.** Never rename or delete an existing IndexedDB store without a migration
   that copies data. Bump `DB_VERSION` and migrate in `onupgradeneeded`.
6. **Minimal dependencies.** Prefer built-in browser APIs and existing code. No UI kit, no state
   library, no icon package.
7. **Do not touch other folders** in the workspace (the Unity review copy and system settings).
8. **No paid services.** Lovable defaults: IndexedDB, Sites/GitHub Pages static hosting.

## Conventions

- Domain records use `id` and a local-day `date` in `YYYY-MM-DD` (see `src/db/types.ts`).
  Timestamps use ISO strings.
- Settings are a single record `{ id: 'app' }` merged through `normalizeSettings`, so new fields
  get defaults without losing stored values.
- All UI text goes through `src/i18n/he.ts` and `src/i18n/en.ts`; both must have identical keys
  (enforced by `src/i18n/i18n.test.ts`). Never hardcode visible Hebrew/English strings in JSX.
- Use logical Tailwind utilities (`ms-`, `me-`, `ps-`, `pe-`, `text-start`) so RTL works.
- Respect safe areas: `pt-safe` / `pb-safe` utilities, bottom nav already pads itself.
- Design tokens live in `src/index.css` (`--app-*`); use `bg-surface`, `text-muted`,
  `text-accent`, `border-line` instead of raw hex values.
- Keep `CHANGELOG.md` updated for every change and mark stage progress in `PROJECT_PLAN.md`.

## Storage map (v2)

`settings`, `workouts`, `exercises`, `boxingSessions`, `foods`, `meals`, `diary`, `weights`,
`steps`, `activity`, `active`, `routines`, `recipes`, `measurements`, `recovery`, `planner`,
`photos`. The v2 upgrade only adds stores and indexes, so v1 data is preserved; any further schema
change must bump `DB_VERSION` and migrate the same way.

## Feature map

- Workout logging and history: `src/db/workouts.ts`, `src/screens/workouts/*`.
- Nutrition, foods, recipes: `src/db/nutrition.ts`, `src/screens/nutrition/*`.
- Body metrics and activity: `src/db/body.ts`, `src/screens/ProgressScreen.tsx`.
- Backup/restore: `src/db/backup.ts`, wired in `SettingsScreen`; CSV export in `src/lib/csv.ts`.
- Smart coach and recovery scoring: `src/lib/coach.ts`, `src/hooks/useCoachData.ts`.
- Weekly planner and recovery screens: `src/db/planner.ts`, `src/db/recovery.ts`,
  `src/screens/workouts/PlannerScreen.tsx`, `src/screens/progress/RecoveryScreen.tsx`.
- Barcode lookup: `src/lib/openfoodfacts.ts` (optional, ODbL, imported as unverified).
- Exercise library includes an interactive muscle map (`src/components/MuscleMap.tsx`).
- AI food scanner: `src/lib/ai/*` (manual by default; optional Gemini with the user's own key).
  Never ship a key, never proxy photos through a server, never invent scan results.

## Deployment

Static build. GitHub Pages: `VITE_BASE=/<repo-name>/ npm run build`, publish `dist/`.
PWA install requires HTTPS (except localhost), so LAN testing over `http://192.168.x.x` will not
register the service worker.
