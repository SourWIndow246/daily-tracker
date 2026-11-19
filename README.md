# Daily Tracker

An offline-first PWA for logging your day (habits, mood, sleep, water, money, tasks, journal) on phone and laptop. See [docs/PLAN.md](docs/PLAN.md) for the plan and [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md) for the build contracts.

## Setup

```bash
npm install
cp .env.example .env.local   # optional: Supabase URL + anon key (sync is added later)
npm run dev
```

## Scripts

| Script              | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Vite dev server                                      |
| `npm run build`     | Type-check, then production build + service worker   |
| `npm run preview`   | Serve `dist/` on http://localhost:4173               |
| `npm run typecheck` | `tsc -b --noEmit` (strict)                           |
| `npm run lint`      | ESLint (typescript-eslint, react-hooks, jsx-a11y)    |
| `npm run format`    | Prettier                                             |
| `npm test`          | Vitest (watch); add `-- --run` for one pass          |
| `npm run coverage`  | Vitest with v8 coverage                              |
| `npm run e2e`       | Playwright (`mobile` 375x812 and `desktop` 1280x800) |

## Folder map

```
src/
  app/        shell: App, Layout, registry, providers, quick-add, sync indicator
  core/       types, zod schema, Dexie db, repo (all data access), dates, settings, sync bus/status
  ui/         design-system components (Button, Sheet, Scale, Heatmap, Toast, ...)
  features/   one folder per feature; each exports `module: FeatureModule` from index.ts
  styles/     tokens.css (design tokens), globals.css (Tailwind v4 theme + base)
  test/       Vitest setup (jest-dom, fake-indexeddb)
tests/e2e/    Playwright specs
scripts/      make-icons.mjs regenerates the placeholder PWA icons in public/
docs/         plan, master prompt, per-agent briefs
```

## Conventions

- Data goes through `src/core/repo.ts` only; dates are local `YYYY-MM-DD` keys from `src/core/dates.ts`.
- Use `ui/` components and the CSS tokens; no hard-coded colours.
- A feature plugs in by exporting a `FeatureModule` (routes, nav, today widgets, quick-add, insight cards) from `src/features/<id>/index.ts`.

## Deploy

Live at **https://daily-tracker-527.pages.dev** (Cloudflare Pages project `daily-tracker`).

1. Put the public Supabase config in `.env.production.local` (gitignored):
   `VITE_SUPABASE_URL=...` and `VITE_SUPABASE_ANON_KEY=sb_publishable_...` (never a secret/service-role key).
2. `npx wrangler@4 login` once, then `npm run deploy` (builds and uploads `dist/`, including `_headers`).
