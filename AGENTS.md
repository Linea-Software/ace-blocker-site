# Ace Blocker Site — Agent Guide

Marketing website, account portal, Pro subscriptions (DodoPayments), cloud API ("Ace Server"), encrypted cloud backups, and CDN distribution for Ace Blocker.

**Stack:** SolidJS 2.0 (SSR via Vite 8 start mode), `@solidjs/router`, `filesystem-routing`, Elysia (`/api/*`), Better Auth (`/api/auth/*`), Drizzle ORM + PostgreSQL, Tailwind CSS v4, Paraglide i18n, Pino, Cloudflare R2.

---

## 1. Runtime & Commands

Use **Bun** exclusively (`bun install`, `bun run`, `bun`, `bun add`). Never use `npm`, `yarn`, or `pnpm`.

- **Local dev:** `bun run setup` (configures `.env`, entitlement keys, Podman PostgreSQL, migrations) then `bun run dev` at `http://localhost:5173/`. Do not start a second dev server if one is already running.
- **Dev admin:** `dev@example.com` / `dev-password` (or custom `DEFAULT_ADMIN_*` in `.env`). Seeders only run against loopback PostgreSQL.
- **Checks:**
  - `bun run check` — compiles Paraglide + `tsc --noEmit`
  - `bun run lint` — compiles Paraglide + `prettier --check .` + `oxlint --type-aware`
  - `bun run format` — Prettier formatting
  - `bun run test:unit -- --run` — Vitest unit tests
  - `bun run test:e2e` — Playwright isolated production-artifact suite (uses disposable Podman DB; never touches `.env` or production)
  - `bun run verify-screenshots` — captures light/dark UI screenshots (requires dev server + Podman DB)
- **Setup & env:** See [`README.md`](README.md) for Podman setup, environment validation (`[ACE ENV ERROR]` fail-closed checks), and Drizzle baseline (`0000` + `0001_envelope_backup.sql`). Never run `bun run db:delete` as an automatic migration fix.

---

## 2. SolidJS 2.0 & UI Rules

Consult [`docs/SOLIDJS_2_ARCHITECTURE.md`](docs/SOLIDJS_2_ARCHITECTURE.md) and the installed `solid-2.0` / `reactivity-diagnostics` skills (or `node_modules/solid-js/CHEATSHEET.md`). Never use Solid 1.x, React, or Svelte patterns.

- **Reactivity:** components execute once. Read `props` lazily inside JSX, `createMemo`, or `createEffect(compute, apply)` (two-argument form). Use `onSettled` for browser setup/teardown and `<Loading>` for async boundaries.
- **UI & icons:** use Solid `.tsx` primitives in `src/lib/components/ui/` and `@lucide/solid`. Name reusable and `./_components/` files in `UpperCamelCase.tsx`.
- **Visual identity & unbiased UI/UX review:** use [`docs/ui-identity.md`](docs/ui-identity.md) (Signal amber `#FFB000`, Porcelain/Midnight surfaces, Plus Jakarta Sans / IBM Plex Mono, crisp borders) as the **current baseline**, not immutable dogma. When reviewing or improving pages, critique rendered screenshots without status-quo bias (as a first-time visitor) and do not hesitate to propose or execute radical structural redesigns when they improve clarity, hierarchy, conversion, or visual craft. Keep hard constraints intact (security, auth, billing, SEO, Paraglide i18n, accessibility, SolidJS 2.0 conventions, and local-only demos). Use official logos from `ace-lockup-{light,dark}-no-tagline-transparent.svg` (keep navbar logo legible at 48 px) and favicons `ace-icon-*-transparent.svg`. Theme-dependent artwork must follow CSS `.dark` rather than hydration-time JS guesses.
- **Marketing demos (`/features/network-blocks`, `/features/resistance`):** deterministic local illustrations in `src/lib/components/marketing/` (`DemoPlayback.ts`, `BlockedBrowserDemo.tsx`, `ResistanceDemo.tsx`). Never connect them to the desktop engine or make external requests. Preserve reduced-motion support, `resistance-layout` container query (`<=760px`), and manual playback priority. Run `bun x playwright test --config e2e/marketing-features.config.ts` and `bun scripts/capture-marketing-demos.ts` when changing feature demos.

---

## 3. Localization (Paraglide) & SEO

- All user-facing strings go through Paraglide (`import * as m from "$lib/paraglide/messages.js"`, `m.snake_case_key()`).
- Edit only `messages/en.json` by default unless asked to translate. Read [`docs/LLM_LOCALIZATION_WORKFLOW.md`](docs/LLM_LOCALIZATION_WORKFLOW.md) and [`docs/ITALIAN_TERMINOLOGY.md`](docs/ITALIAN_TERMINOLOGY.md) when updating translations.
- Paraglide uses URL-first locale detection; use `localizeHref` on public links.
- Production origin is `https://aceblocker.com` (`src/lib/seo.ts`). `/faq` is localized in EN/IT/ES/DE; other indexable pages are EN/IT (`localesForPath` gates SEO indexing). Keep visible FAQ answers and JSON-LD in sync; see [`docs/SEO.md`](docs/SEO.md).

---

## 4. Architecture & Project Structure

- `src/App.tsx`, `src/Document.tsx`, `src/router.ts`: Solid 2 router shell and SSR HTML document.
- `src/middleware.ts`: dispatches `/api/*` (except `/api/desktop-auth/*`) to Elysia (`src/lib/server/api/app.ts`), device-link HTTP handlers, and Paraglide/page SSR.
- `src/routes/`: Solid `.tsx` pages, layouts, `data.ts` server queries (`'use server'`), and route-local `./_components/`.
- `src/lib/api-client.ts`: Elysia Eden client (`AppType`). OpenAPI docs at `/api/docs` (dev) and `/api/v1/openapi.json`.
- `src/lib/auth-client.ts`: framework-neutral Better Auth client + Solid 2 session adapter (do **not** import `better-auth/solid`).
- `src/lib/server/`:
  - `auth.ts`: Better Auth config.
  - `db/`: `auth-schema.ts` (regenerated via `bun run gen:auth-schema` — keep hand-added `user.locale`), `schema.ts` (`proStatus`, `backups`, `relations`), `artifacts-schema.ts`.
  - `api/routers/`: modular Elysia routers.
  - `cdn/`: Cloudflare R2 S3-compatible helpers (`r2.ts`, `common.ts`, `upload.ts`, `get.ts`, `delete.ts`).
  - `logger.ts`: Pino structured logging (`createLogger('component:name')`). **Never use `console.log`/`console.error`** on the server; never log secrets, query strings, or backup payloads.

---

## 5. Security, Billing & Release Invariants

- **Native desktop auth:** `Settings → License → Connect account` opens the system browser with PKCE S256 and a loopback callback. Only `/api/desktop-auth/{authorize,exchange}` handle this flow (`docs/DESKTOP_AUTH.md`). Never mint or expose raw API keys in browser JS, and never log verifiers, codes, or keys.
- **Cloud backups:** Pro clients upload/restore `EngineBackup` JSON over HTTPS; server encrypts at rest with per-backup AES-256-GCM DEKs wrapped by a systemd-loaded KEK (`docs/CLOUD_BACKUP_ENVELOPE_ENCRYPTION.md`). Use `no-store` responses and preserve account isolation.
- **DodoPayments:**
  - Currency detection on `/get-pro` and `/checkout` trusts only `X-Ace-Visitor-Country` from Nginx/trusted edge IPs (never raw client `CF-IPCountry` / `CDN-RequestCountryCode`).
  - Signup never contacts Dodo in local dev; price sync failures log warnings in dev without faking products.
  - Webhooks (`POST /api/auth/dodopayments/webhooks`) verify Svix signatures and enforce idempotency via `dodo_webhook_events` (`src/lib/server/webhook-events.ts`).
  - `src/lib/server/billing-subscription.ts` reconciles subscriptions by verified email; missing customer linkage must not cause HTTP 400 or revoke manual Pro grants.
  - Test webhooks locally with `bun scripts/test-dodo-webhooks.ts` (requires running dev server + DB).
- **Site packs & installers:**
  - `src/lib/server/ace-hosts-site-packs.ts` syncs canonical `site-pack-*.zip` releases from `Linea-Software/ace-hosts` GitHub Releases (startup + monthly 2nd at 04:00 UTC + admin trigger), verifying SHA-256 before mirroring to Cloudflare R2.
  - Admin installer uploads validate binary structure (`src/lib/server/installer-artifact-validation.ts` — MSI, x64 PE/WiX Burn, tar.gz ELF), never filename/MIME alone. In production, Windows MSIs only enter through the signed CI/offline pipeline (`docs/DESKTOP_UPDATES.md`).
  - macOS downloads remain inactive (`src/lib/public-download-platforms.ts`) until validated on Mac.
  - `/download` shows one selected-platform installer card + terminal command (`installer-command.ts`); release notes are deferred (`docs/FEATURE_BACKLOG.md`).
  - `/get-pro` keeps Free vs Pro Resistance tiers aligned with `ace-blocker/docs/RESISTANCE_TIERS.md`.

---

## 6. Skills

Project skills live in `.agents/skills/` (check `skills-lock.json`). Use `solid-2.0`, `solidjs-v2`, `reactivity-diagnostics`, `better-auth-*`, `drizzle-orm-patterns`, `elysiajs`, `dodo-best-practices`, `checkout-integration`, `subscription-integration`, `zod`, `vitest`, `playwright-*`, and `paraglide-js-internationalization-i18n`. Do not use Svelte or React component patterns.
