# Ace Blocker: Writing Rules & Localization Workflow

> Shared editorial guide for **Ace Blocker Site** and **Ace Blocker Desktop**.
> This document replaces earlier LLM-generated rules. Keep it short, concrete, and free of historical counts.

## Core Principles

1. **Write for a person, not a spec.** State what happens or what the user can do in plain words.
2. **One sentence, one point.** Cut filler intros (_"This section allows you to..."_, _"Here you can..."_).
3. **Prefer verbs over abstract nouns.** Say _"Choose when to block"_ instead of _"Configuration of blocking schedules"_.
4. **Never translate word for word.** Adapt sentence order and idioms to the target language while keeping exact facts, limits, and terms.
5. **Be truthful about limits.** Never imply a lock blocks extra sites, a download enables blocking, or a website plan activates the desktop app.
6. **Keep one term per concept.** Do not rotate synonyms for the same feature across screens.

## Tone by Surface

- **Desktop app (`ace-app`):** Calm, brief, operational. No hype, no moralizing, no exclamation marks.
- **Website (`ace-blocker-site`):** Direct and readable, with slightly stronger headings. Every claim must remain concrete and verifiable.
- **Both:** Use the informal singular register in languages that distinguish it: Italian `tu`, German `du/dein`, Spanish `tú`.

## Rules by UI Element

| Element                | Rule                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Button / action        | 1–3 words, imperative verb (`Save changes`, `Protect`, `Download`).                   |
| Label / nav item       | Short noun phrase, consistent with the glossary (`Network Blocks`, `Settings`).       |
| Helper text / tooltip  | Max 1–2 short sentences. Add context the label does not already say; never repeat it. |
| Status / error message | Say what happened and what the user can do next. Never expose raw transport errors.   |
| Warning / lock dialog  | State duration, what cannot change, and when editing resumes. No vague reassurance.   |
| Marketing heading      | Clear benefit or mechanism in plain speech. No buzzwords, superlatives, or slogans.   |
| Legal / billing text   | Exact meaning first. Distinguish charge, renewal, cancellation, and refund rules.     |

## Anti-Patterns to Cut

| Avoid (robotic / bureaucratic / calque)                           | Prefer (natural / direct)                                             |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| _This section lets you configure your network block settings._    | _(Remove if the heading is clear, or explain the effect in 1 line.)_  |
| _Il blocco blocca i siti..._ (literal `Lock` + `Block` collision) | _La protezione non aggiunge siti: impedisce di indebolire le regole._ |
| _Configurazione delle fasce orarie di applicazione delle regole_  | _Scegli quando attivare il blocco_                                    |
| _La privacy fin dalla progettazione_ (in casual UI/marketing)     | _Progettato per proteggere la tua privacy_ / _I dati restano sul PC_  |
| _Prezzo ricorrente_ / _release autenticate_                       | _Pagamento ricorrente_ / _versione verificata_                        |
| _Please note that you can..._ / _Si ricorda che è possibile..._   | State the fact directly: _You can..._ / _Puoi..._                     |

## Sources of Truth

1. **Product behavior:** Current code and product docs (Network Blocks, locks, schedules, Resistance, billing, privacy). If copy contradicts behavior, flag it—do not guess.
2. **Terminology:** Approved locale glossaries in `ace-blocker-site/docs/`:
    - Italian: [`ITALIAN_TERMINOLOGY.md`](ITALIAN_TERMINOLOGY.md)
    - German: [`GERMAN_TERMINOLOGY.md`](GERMAN_TERMINOLOGY.md)
    - Spanish: [`SPANISH_TERMINOLOGY.md`](SPANISH_TERMINOLOGY.md)
3. **English source:** `messages/en.json` in each repo. Fix ambiguous English **at the source** before translating.
4. **Technical i18n:** Paraglide (`import * as m from "$lib/paraglide/messages.js"` and direct `m.snake_case_key()` calls). Use **Bun**, never npm/pnpm/yarn.

## Workflow per Batch

1. **Batch by screen or flow (20–50 keys).** Include key, English text, control type, screen goal, placeholders, and screenshot when available.
2. **Draft with an LLM.** Give the locale, register (`tu`/`du`/`tú`), glossary, and the anti-pattern table above. Return only a valid JSON object with identical keys.
3. **Independent editorial pass.** In a separate pass, check only: (a) changed/missing meaning, (b) robotic phrasing or calques, (c) wrong glossary terms, (d) placeholder/plural errors, (e) truncation in context. Do not rewrite text that already reads naturally.
4. **Human review for high-risk text.** Locks, anti-tampering, irreversible actions, privacy, Terms, prices, trials, renewals, and cancellation require native/legal review before publication.
5. **Technical & visual checks.** Compile Paraglide, run repo checks, inspect light/dark and narrow-width screenshots, and verify real plural counts (`countMessage` for 0 / 1 / many).

## Mandatory Technical Constraints

- Keep exact JSON keys, structure, and string values—no comments or Markdown inside JSON.
- Preserve placeholders (`{days}`, `{count}`, `{version}`, `{name}`), brand names, URLs, markup, and escape sequences.
- Never concatenate translated fragments in English word order.
- Do not invent unsupported ICU syntax; use `src/lib/utils/count-message.ts` or explicit keys for `0`, `1`, and `>1`.
- Never mark a page/locale as complete or indexed while required content remains in English.
- Never send secrets, credentials, or personal data in translation prompts.

## Reusable Prompts

**Drafting prompt:**

> You are a native **[locale]** UX writer for Ace Blocker. Adapt the attached JSON keys from English for **[app/site + screen]**. Register: **[tu / du / tú]**. Follow **[glossary]** and keep every sentence short, direct, and natural. Avoid calques, bureaucratic nouns, filler intros, exclamation marks, and marketing fluff. Preserve all keys, placeholders, URLs, and product limits. If the English source is ambiguous, do not guess—report the key separately. Return only one valid JSON object.

**Review prompt:**

> Review the draft **[locale]** JSON against English, UI context, and **[glossary]**. Report only: (1) meaning errors or missing limits, (2) robotic phrasing or calques, (3) inconsistent terms, (4) broken placeholders/plurals, (5) likely truncation. For each issue return key, severity, suggested text, and a one-line reason. Leave natural text untouched. Mark `needs_review` when a product decision is needed.

## Known English-Source Ambiguities to Fix

Fix these in `messages/en.json` first rather than patching them only in translations:

- **Site:** `faq_a1`, `home_what_is_description` — clarify that locks protect rules from being weakened; they do not extend blocking outside scheduled hours.
- **Desktop:** `category_apply_note` — clarify that a downloaded list is not active until added to a Network Block with a schedule (and refers to the sites it contains).
- **Desktop:** `onboarding_resistance_toggle_hint` — remove obsolete reference to adjustable intensity levels.
- **Desktop:** `onboarding_welcome_body` — state accurately what requires Pro (or avoid implying Resistance is Free).
- **Desktop:** `tour_blocked_attempts_body` — clarify that the counter tracks blocked **attempts**, not unique sites.

## Repository Checks

- **Website (`ace-blocker-site`):**
    - Source: `messages/en.json`. Use `m.snake_case_key()` and `localizeHref` for links.
    - Run `bun run check`, relevant tests, and `bun run seo:audit` when available.
    - Check `localesForPath` in `src/lib/seo.ts`: only expose a locale when its content and metadata are complete.
    - Keep visible FAQ answers and JSON-LD in sync.
- **Desktop (`ace-blocker/apps/ace-app`):**
    - Source: `messages/en.json`. Use direct `m.snake_case_key()` calls (never dynamic `m[key]`).
    - Run `bun run i18n:audit` (checks EN key references, not target coverage) and `bun run check`.
    - Add a locale to Paraglide settings and the language selector only when its catalog is ready.
