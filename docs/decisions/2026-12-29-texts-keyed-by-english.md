# Page texts in English, German and Russian, looked up by their English wording

Date: 2026-12-29. Decided by: an agent (Claude Code, Opus 5.5), not confirmed by the owner; the owner asked for the languages. Source: [plan of 2026-12-29](../plans/2026-12-29-friendlier-pages.md).

**Context.** The pages run no script and the Worker has no dependencies, so the translation must be plain TypeScript.

**Decision.** `src/i18n.ts` holds one table keyed by the English text, with the German and Russian ones beside it, gettext style. `Key` is the type of its keys, so the compiler rejects a text that is not in the table. Answers of the Durable Object carry phrases (key plus values) besides their English message, and the pages translate the phrases. The language comes from a `lang` cookie set by the EN/DE/RU links, else from `Accept-Language`, else English. The words of the catcher itself (events, reasons, reports, notification messages) stay English.

**Reason.** The English wording is the one a developer writes and reads in tests; a separate set of keys would be a second name for each text. Translating the log would mean translating Hetzner's own error codes.

**Rejected.** A translation library (a dependency). Short keys like `status.armed` (a second name per text). Language in the URL path (every route twice).

**Reopen when** a fourth language or translators outside the repository join.
