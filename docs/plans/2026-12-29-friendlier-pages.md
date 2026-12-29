# Plan: friendlier pages

Spec: [2026-12-29-friendlier-pages.md](../specs/2026-12-29-friendlier-pages.md), approved by the owner on 2026-12-29 ("1+2").

| Step                                                                                                           | Acceptance | Files                                            | Check                                                          |
| -------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------ | -------------------------------------------------------------- |
| 1. Saved defaults: a purchase deletes only the token; the next name is proposed one higher                     | 2          | `src/object.ts`                                  | object and setup tests                                         |
| 2. History: table `runs`, written by every change of phase                                                     | 2          | `src/object.ts`                                  | object tests                                                   |
| 3. Server list and catch list: rows from `/server_types` and `/locations`, filters, add and remove             | 6, 7, 8    | `src/wizard.ts`, `src/object.ts`, `src/index.ts` | wizard, object and worker tests                                |
| 4. Languages: `src/i18n.ts`, phrases instead of finished sentences in answers, language from cookie or browser | 3, 4       | `src/i18n.ts`, `src/object.ts`, `src/index.ts`   | i18n test renders every page in de and ru with no missing text |
| 5. Redesign of every page after the mockup, pages Servers and History                                          | 1          | `src/page.ts`                                    | page tests, screenshots of the demo                            |
| 6. Docs: README words, how-it-works, AGENTS layout to `docs/architecture.md`, `docs/decisions/`                | issue #10  | docs                                             | review                                                         |
| 7. Check, PR, fast-forward, deploy to the owner's Worker                                                       | 5, 8       |                                                  | `npm run check`, live page                                     |

Decisions taken while planning:

- Texts are looked up by their English wording, gettext style, instead of invented keys: the English stays readable in the code and tests, and a missing German or Russian text is found by rendering every page in a test. Decided by: the agent (Claude Code, Opus 5.5), not confirmed by the owner.
- An answer of the object carries its phrases, each a template with values, next to the English message, so that the page can translate it without parsing sentences. Decided by: the agent, not confirmed.
- History rows are written where the state changes (`#change`), not by each caller, so that no path from armed to bought, stopped or idle is missed. Decided by: the agent, not confirmed.
