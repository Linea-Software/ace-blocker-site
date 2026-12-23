---
name: ace-ui-solid
description: Build and style Ace Blocker UI components using SolidJS 2.0, Tailwind CSS v4, @lucide/solid, and the Ace instrument visual identity. Use when creating or editing UI components in ace-app or ace-blocker-site.
---

# Ace UI (SolidJS 2.0 + Tailwind v4)

Build accessible, disciplined interfaces for **Ace Blocker** (`ace-app` and `ace-blocker-site`) using **SolidJS 2.0**, **Tailwind CSS v4**, and **`@lucide/solid`**.

## Hard Constraints

- **Solid 2 only:** never use React (`className`, `useState`, `useEffect`), Solid 1.x (`solid-js/store` legacy patterns, single-arg `createEffect`), or Svelte (`$state`, `$props`, `class:`).
- **Attributes:** use `class` (not `className`), `for` (not `htmlFor`), and `classList` / arrays for conditional classes.
- **Reactivity:** components execute once. Never destructure reactive `props` in the function signature; read `props.foo` inside JSX, `createMemo`, or `createEffect(compute, apply)`.
- **Icons:** use `@lucide/solid` (never `@lucide/svelte` or `lucide-react`).
- **Strings:** all user-facing copy must use Paraglide (`import * as m from "$lib/paraglide/messages.js"`, `m.key()`).

## Ace Visual Identity

Follow `docs/ai/UI_IDENTITY.md` (and `docs/ui-identity.md` in each repo):

- **Palette:** warm Paper/Ink/Mineral/Gunmetal neutrals with **Signal amber (`#FFB000`)** reserved for enforcement, active locks, interventions, and primary commitments.
- **Typography:** IBM Plex Sans, IBM Plex Sans Condensed, and IBM Plex Mono (`tabular-nums` for counts, timers, and hashes).
- **Surfaces & geometry:** crisp `1px` borders, structural rails, and inset surfaces over floating shadows, glassmorphism, or decorative gradients. Modest corner radii.
- **Theme:** support both light and dark modes via CSS tokens (`.dark` class / Tailwind v4 `@theme` variables), never hardcoded hex colors in components.

## Component & Layout Patterns

- **Scope CSS:** Solid does not auto-scope `<style>` blocks. Scope component CSS under a component root class or CSS module (`.module.css`) so generic tags (`button`, `span`, `h2`, `dialog`) never leak globally.
- **Container queries:** prefer container queries (`page`, `ace-workspace`, `inspector`, `resistance-layout`) over raw viewport breakpoints so components adapt in narrow windows (320px+) and desktop panes (800×600+).
- **Accessibility:**
  - Never communicate state by color alone; pair with icon, label, or pattern.
  - Modals/dialogs must trap keyboard focus, restore focus on close, keep background inert, and respect `prefers-reduced-motion`.
  - Ensure interactive controls have accessible names and visible focus rings.
- **Reuse:** prefer existing primitives in `src/lib/components/ui/` before creating new ones.
