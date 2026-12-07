# Atelier AI — Project Knowledge & Workflow

## 1. Architecture Overview
Monorepo using **npm workspaces** (`packages/*`, `apps/*`, `workers/*`):
- **`supabase/`**: Postgres schema (`schema.sql`) and migrations (`migrations/002_import_and_analytics.sql`) with RLS policies, private `wardrobe-images` storage bucket, `wear_logs`, and `wardrobe_item_stats` (`security_invoker = true`).
- **`packages/shared`**: Shared TypeScript domain types (`types.ts`) and Gemini structured JSON schemas (`schemas.ts`).
- **`workers/stylist-api`**: Cloudflare Worker (`src/index.ts`) with Supabase JWT auth guard, CORS handling, `/api/analyze-item`, `/api/import-url` (3-tier extraction), `/api/scan-tag` (care-label OCR + Search Grounding), `/api/proxy-image` (SSRF-validated), and `/api/style-outfit` (5-day anti-repeat, anchor lock, revive mode).
- **`apps/web`**: Vue 3 + Vite + Tailwind CSS v4 + Pinia + `motion-v` + tree-shaken `echarts` + `@lucide/vue` + lazy-loaded `@imgly/background-removal` + `vite-plugin-pwa` (with Web Share Target).

## 2. Live Infrastructure ($0 Free Tier)
- **GitHub:** `https://github.com/mrsdbskn/mrsdbskn-wardrobe` (branch `master`)
- **Frontend (Vercel):** `https://mrsdbskn-wardrobe.vercel.app` (connected to GitHub `Root Directory: apps/web`, auto-deploys on every push to `master`).
- **API (Cloudflare Worker):** `https://atelier-stylist-api.mrsdbskn.workers.dev`
- **Database & Auth (Supabase):** `https://wdzcwnvwvmvcjrvxqivl.supabase.co`

## 3. UI & Engineering Conventions
- **M3 OLED Tokens:** `#000000` OLED base, `#0E0E12` surface-1, `#17171E` surface-2, `#FF6D2E` terracotta accent, `#38BDF8` climate cyan.
- **Motion:** Reuse `useM3Motion` (`stiffness: 400, damping: 30`) and `BlurIconTransition.vue`; respect `prefers-reduced-motion: reduce`.
- **Icons:** Use `@lucide/vue` (not the deprecated `lucide-vue-next`).
- **Cutout Engine:** Adaptive studio-backdrop flood-fill (`#FFFFFF` and light-grey `#EEEEEE` studio shots with 1px edge feathering & auto-trim) + lazy-loaded `@imgly/background-removal` fallback for camera photos.
- **Currency:** Frankfurter API (`api.frankfurter.app`) live & historical CHF conversion in `CaptureDrawer.vue`.
- **Security:** Never commit `.env.local` or `.dev.vars` (protected by `.gitignore`). Route external images through `/api/proxy-image`.

## 4. Verification Gates
Before committing:
1. `npm run typecheck` (`packages/shared`, `workers/stylist-api`, `apps/web`)
2. `npm --workspace=apps/web run build` (when `apps/web` changes)

## 5. GitHub Auto-Push & Living Docs Rule
- **Keep `PROJECT.md` updated as we go** whenever new features, endpoints, env vars, or architectural changes are made.
- **Always commit and push changes to GitHub (`git push origin master`) automatically** after completing edits and passing verification gates, so the repository and Vercel production deployment stay in sync.
