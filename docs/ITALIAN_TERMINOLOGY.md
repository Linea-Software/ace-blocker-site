# Italian Glossary & Style Rules (it-IT)

> Canonical Italian (`it-IT`) terminology for **Ace Blocker Site** and **Ace Blocker Desktop**.
> Pair with [`LLM_LOCALIZATION_WORKFLOW.md`](LLM_LOCALIZATION_WORKFLOW.md) for general writing rules and workflow.

## Register & Tone

- **Always use informal `tu` (`ti`, `tuo`, `puoi`)** across app, site, FAQ, and emails. Never switch to `Lei`.
- Write natural, everyday Italian—short sentences, active verbs, zero bureaucratic filler.
- Never use generic `blocco` for both **Network Block** and **Lock** when it could confuse the user.

## Approved Terminology

| English concept               | Italian term                                     | Action / state / usage notes                                                                                                     |
| ----------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Network Block                 | **blocco di rete**                               | Sites/categories linked to a schedule. Use **blocco** alone only when the context is clearly website filtering.                  |
| Lock / time-lock              | **protezione** (context: **protezione a tempo**) | Prevents disabling or weakening active rules. Does **not** add sites or extend hours. Action: **Proteggi**. State: **Protetto**. |
| Schedule                      | **programmazione** / **orari**                   | Days and times when a block applies. Prefer **orari** in tight UI space.                                                         |
| Resistance Mode               | **modalità Resistenza**; short: **Resistenza**   | Reduces distractions on supported sites (feeds, video, colors, delays). Not a Network Block.                                     |
| Categories                    | **categorie**                                    | Curated lists provided by Ace (some Free, full catalog Pro).                                                                     |
| Custom Lists                  | **liste personalizzate**                         | User-imported domain lists (Pro).                                                                                                |
| Downloaded vs enabled         | **scaricata** vs **aggiunta al blocco**          | Downloading a list does not enforce it. Add it to a Network Block with active hours.                                             |
| Blocking attempts             | **tentativi bloccati**                           | Counts blocked access attempts, not unique domains.                                                                              |
| Settings                      | **Impostazioni**                                 | Same label everywhere: nav, headings, tooltips, instructions.                                                                    |
| Free / Pro                    | **Free**, **Pro**                                | Keep plan names unchanged.                                                                                                       |
| Recurring payment             | **pagamento ricorrente**                         | Never _prezzo ricorrente_. Distinguish charge, renewal, price, and cancellation.                                                 |
| Authenticated product release | **versione verificata**                          | Never _release autenticate_. Verified does not automatically mean installable.                                                   |
| Private by Design             | **Progettato per la privacy**                    | Avoid the stiff legal calque _Privacy fin dalla progettazione_ in UI/marketing; keep exact legal wording only in Privacy/Terms.  |

## Plurals & Agreement

Provide complete strings for **zero, one, and many** using `countMessage` (or explicit keys):

- `Nessun blocco`, `1 blocco`, `2 blocchi`
- `Nessun tentativo`, `1 tentativo`, `2 tentativi`
- `Nessuna visita`, `1 visita`, `2 visite`

Do not inflect invariable loanwords (`record`, `account`, `backup`).

## Before Publication

- **Legal review:** Privacy, Terms, encryption, backup, retention, third parties, refunds, and liability claims require independent legal review before publication.
- **English source issues:** Track and fix source ambiguities in `messages/en.json` (see [`LLM_LOCALIZATION_WORKFLOW.md`](LLM_LOCALIZATION_WORKFLOW.md#known-english-source-ambiguities-to-fix))—do not silently change English meaning only in Italian.
- **Verification:** Check placeholders, compile Paraglide, run repo checks, and inspect real light/dark and narrow-screen screenshots.
