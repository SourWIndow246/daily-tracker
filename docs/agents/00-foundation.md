# Agent 0 — Foundation (runs first, alone)

**Allowed paths:** whole repo. **Goal:** a compiling, tested skeleton that 5 parallel agents can build on without touching shared files.

## Tasks
1. **Scaffold** with `npm create vite@latest . -- --template react-ts` in `C:\D\daily-tracker` (folder already has `docs/` — keep it).
2. **Install** (exact list, nothing else):
   - deps: `react-router dexie dexie-react-hooks @supabase/supabase-js recharts date-fns zod uuid lucide-react motion marked dompurify @radix-ui/react-dialog @radix-ui/react-tabs @radix-ui/react-slider @radix-ui/react-toggle @radix-ui/react-radio-group @fontsource-variable/fraunces @fontsource-variable/inter-tight`
   - dev: `tailwindcss @tailwindcss/vite vite-plugin-pwa vitest @vitest/coverage-v8 jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom fake-indexeddb @playwright/test @axe-core/playwright eslint typescript-eslint eslint-plugin-react-hooks eslint-plugin-jsx-a11y eslint-plugin-react-refresh prettier`
3. **Config:** `tsconfig` strict + `noUncheckedIndexedAccess`; path alias `@/` → `src/`; ESLint flat config with jsx-a11y recommended; Prettier; Vitest (jsdom, setup file importing `@testing-library/jest-dom` and `fake-indexeddb/auto`, coverage v8); Playwright config with projects `mobile` (375×812, isMobile) and `desktop` (1280×800), `webServer: npm run preview`.
4. **Scripts:** `dev`, `build`, `preview`, `typecheck` (`tsc -b --noEmit`), `lint`, `format`, `test` (vitest), `coverage`, `e2e`.
5. **PWA:** `vite-plugin-pwa` with `registerType: 'prompt'`, manifest (name "Daily Tracker", short_name "Daily", theme/bg colours from tokens, `display: standalone`, maskable placeholder icons 192/512 in `public/`), Workbox precache app shell, runtime cache fonts. Update-available toast.
6. **Design tokens + globals** exactly per Shared Contracts (`src/styles/tokens.css`, `globals.css`), Tailwind v4 `@theme` mapping tokens, light/dark/system via `data-theme` on `<html>`, `prefers-reduced-motion` reset, safe-area padding utilities, tabular-nums utility.
7. **`src/core/`:** `types.ts`, `schema.ts` (zod schema per type + `NewRow` input schemas), `db.ts`, `repo.ts`, `dates.ts`, `settings.ts`, `syncBus.ts` (tiny emitter `notify/subscribe`), `syncStatus.ts` (store: `offline|idle|syncing|error|signed-out` + `lastSyncedAt`), `ids.ts` (uuid v7). Full unit tests for `dates.ts` (incl. overnight `hoursBetween`, DST-safe ranges) and `repo.ts` (create/update/soft-delete/upsertForDate/one-row-per-day).
8. **`src/ui/`:** every component listed in Shared Contracts, accessible, token-styled, each with a small test. `Sheet` = Radix Dialog, bottom-anchored with drag handle on < md, centred on ≥ md. `SafeMarkdown` = `marked` → `DOMPurify.sanitize` (no `<script>`, no `on*` attrs, links get `rel="noopener noreferrer" target="_blank"`) with an XSS test.
9. **`src/app/`:** `feature.ts` (contract), `registry.ts`, `App.tsx`, `Layout.tsx` (mobile: top bar + bottom tab bar from `nav.mobileTab`, max 5 incl. "More" overflow; desktop ≥ lg: left sidebar), `QuickAddFab.tsx` (opens Sheet listing all `quickAdd` actions; `Ctrl/⌘+K` on desktop), `SyncIndicator.tsx` (reads `syncStatus`; Agent E drives it), `ThemeProvider` (applies theme + accent CSS var from settings), `ToastProvider`, error boundary, 404 page. Today route reads optional `?date=YYYY-MM-DD` and exposes `useSelectedDate()` from `src/app/selectedDate.ts`.
10. **Stub feature modules:** `src/features/{today,habits,health,money,tasks,journal,insights,settings}/index.ts`, each exporting `export const module: FeatureModule = { … }` with a placeholder route rendering `<PageHeader title="…" />` and the `nav` entry from its brief. `today` route is `/`.
11. **Fonts:** import the two `@fontsource-variable` packages in `main.tsx`.
12. `README.md` (setup, scripts, folder map, link to `docs/PLAN.md`), `.gitignore`, `.env.example` (`VITE_SUPABASE_URL=`, `VITE_SUPABASE_ANON_KEY=`).

## Done when
`npm run typecheck && npm run lint && npm run test -- --run && npm run build` all pass; `npm run dev` shows the shell with working navigation at 375 px and 1280 px, light and dark.
