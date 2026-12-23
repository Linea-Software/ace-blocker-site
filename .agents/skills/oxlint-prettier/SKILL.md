---
name: oxlint-prettier
description: Lint and format TypeScript/SolidJS codebases with Oxlint (--type-aware) and Prettier. Use when configuring, running, or fixing lint and formatting issues in ace-blocker-site or Bun/TypeScript projects.
---

# Oxlint & Prettier Workflow

This workspace uses **Oxlint** (with `--type-aware` via `oxlint-tsgolint`) and **Prettier** (with `prettier-plugin-tailwindcss`) — **not ESLint**.

## Commands

Run via **Bun** from the project root (e.g. `ace-blocker-site/`):

```bash
bun run lint      # compiles Paraglide, runs prettier --check . && oxlint --type-aware
bun run format    # runs prettier --write .
bun run check     # compiles Paraglide + tsc --noEmit
```

## Rules & Best Practices

- **Never introduce ESLint configs or plugins** (`eslint.config.*`, `eslint-plugin-react`, `eslint-suppressions.json`).
- **Fix root causes, not suppressions:** avoid adding `oxlint-disable` comments unless genuinely unavoidable (and explain why in a short comment).
- **Formatting exclusions:** `.prettierignore` excludes generated files (`src/lib/paraglide/`), build artifacts, and `.agents/skills/`. Do not reformat vendored/skill files.
- **Type-aware lints:** run `bun run check` alongside `bun run lint` so generated Paraglide types and Solid JSX types stay in sync.
- **Server logging:** in `ace-blocker-site` server modules (`src/lib/server/`), never use `console.log` / `console.error`; use Pino (`createLogger('component:name')`).
