# Everything from the Catcher page: one checklist, one editor per item, your servers on home

Date: 2026-12-31. Decided by: the owner approved [the spec](../specs/2026-12-31-one-place-ux.md) and its five slices; the choices below by an agent (Claude Code, Opus 5.5), not confirmed by the owner.

**Context.** Settings had three editors for what to buy, a wizard and a one-page form that did the same, editors that led to other editors, a Servers page too wide for its main button, and your servers split between Servers and History.

**Decision.**

- The Catcher page is a checklist; each item opens one editor whose Save and Cancel return home (on a first run, to the next item not done). The one-page form `/setup` and the locations step are gone; their addresses redirect.
- Types with their limits and locations are edited together in **What to catch**. Its Up, Down, Remove and Add buttons redraw the page without saving; Save keeps the lists, and the validator reports too many combinations at Save, so there is one check.
- **Add to catch list** on Servers adds the type at the end with today's price and the row's location if it is missing; it refuses a location Hetzner does not offer the type in.
- Choices among a few values are buttons (radio inputs); the full list of time zones is the only dropdown, behind **Another zone**, and wins when used. The zone of a location comes from a fixed table, since Hetzner's API names none.
- Servers sorts by its headings only (chips on a phone), folds filters and columns into one panel and shows each filter in force as a chip that clears it; the button column comes right after the type; narrow screens hide traffic, the CPU kind and the created date.
- The Catcher page lists the project's servers with two GET requests, not while a search runs; purchases are marked by their Hetzner id and shown from the history while Hetzner cannot be read.

**Reason.** One place to look and one model per setting; a press that saved half-typed limits would leave the settings incomplete between presses; a home page that reloads every 5 seconds while watching must not spend Hetzner's request limit, which the polls need.

**Rejected.** Keeping the one-page form beside the editors (two ways to do one thing). Saving on every list press. A sort control besides the headings. Caching the server list in the Durable Object (state that is only a copy).

**Reopen** if the owner wants the project's servers while watching, or a per-device choice of columns.
