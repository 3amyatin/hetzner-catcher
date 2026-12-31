# One place: a UX review and redesign

Date: 2026-12-31. Status: approved by the owner on 2026-12-31, all five slices, each deployed after its checks. Request: [2026-12-31-ux-review.md](../requests/2026-12-31-ux-review.md).
Decided by: an agent (Claude Code), from a walk through every page of the demo (desktop and 375 px) and the code of `src/page.ts` and `src/index.ts`, at `main` 4538880. Confirmed by the owner.

## 1. Review

The app has one job: catch one server. Its pages are cut along the code instead of that job: one page per stored thing (settings record, history log, Hetzner offers). A user who wants to change one thing has to know which of four places holds it.

```mermaid
flowchart LR
  S[Status] -->|Set up / Continue| W[Wizard, 8 steps]
  W <-->|All settings on one page| F[One-page form]
  W -->|Compare all servers| V[Servers]
  F -->|Compare all servers| V
  S -->|Change limit| W2[Step 2]
  V -->|Enter the token| T[Step 1]
  H[History]
  N[Notifications, also while watching]
```

### Findings, most harmful first

| #   | Finding                                                                                                                                                                                                                                                                                            | Where                                                  | Effect                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| F1  | **Three editors for what to buy, with two different models.** Step 2 and the one-page form order types with a `no/1..6` dropdown; the one-page form orders locations with dropdowns, step 3 with up/down buttons; Servers adds rows of type × location with buttons.                               | `/setup/step/2`, `/setup/step/3`, `/setup`, `/servers` | The user cannot tell which one is the truth, or what "Add to catch list" on a cx23 in hel1 does to the location order. |
| F2  | **Two progress models.** The status page shows four steps (Settings, Test, Watching, Server ready); the wizard shows eight. Test and Start exist on both.                                                                                                                                          | `/`, `/setup/step/7`, `/setup/step/8`                  | Two "where am I" answers; the start button is in two places with different texts.                                      |
| F3  | **Raw validator text instead of guidance.** "HETZNER_CATCHER_NOTIFY is missing" etc. on the status page and on step 7; step 8 says "Settings lists what is missing" without a link.                                                                                                                | `/`, `/setup/step/7`, `/setup/step/8`                  | A new user sees environment variable names and no way to the field that fixes it.                                      |
| F4  | **Dead ends and missing links back.** Every editor ends on another editor, never on "back to my catcher"; the locked page and the result card link only to the status; History says "your other servers are on the Servers page"; a bought server is in History, the account's servers on Servers. | most pages                                             | The user navigates by the tab bar and memory.                                                                          |
| F5  | **Dropdowns remain** although the owner asked for selectors: type order, location order (one-page form), system image, existing server, and a time zone list of about 400 entries.                                                                                                                 | `/setup`, steps 2, 4, 6                                | Slow, error-prone, worst on a phone.                                                                                   |
| F6  | **Servers is too wide and too long.** The table cuts off the catch-list column at desktop width and on a phone; filters, columns, "Selected first", sort chips and header sorting stack into five control rows; sort exists twice (chips and headers).                                             | `/servers`                                             | The main button of the page is off screen; two ways to sort.                                                           |
| F7  | **Useful actions are buried.** Test and Paid test order sit under "More"; the logs under "Technical details"; the daily report time is in step 6, the limit in step 2.                                                                                                                             | `/`                                                    | The user does not find the test before starting.                                                                       |
| F8  | **The one-page form duplicates the wizard** field by field, with its own layout.                                                                                                                                                                                                                   | `/setup`                                               | Two places to maintain and to learn; F1 comes from it.                                                                 |

What works and stays: the visual style, the recommendations next to fields, the test message before a channel is saved, the two separate logs, the confirmations for paid actions, the language switch, pages that work without script.

## 2. Goal

A user reaches every part of the catcher from one page, sees there what is missing and fixes it in one click, and every editor returns to that page. There is one editor and one model for what to buy.

## 3. Design

### 3.1 Home is the catcher

`/` becomes the one place. Top to bottom:

1. **Status line**: phase pill, one sentence, the one main button for the current phase (Test, Start watching, Pause, Start a new search). The result of a purchase stays here as today.
2. **Checklist** of the job, replacing both progress models: _Hetzner token · What to catch · Where · The new server · Notifications · Test · Watching_. Each row: done mark, a one-line summary of the current value ("cx23 ≤ 4.49 EUR, then cax11 ≤ 4.99 EUR"), and **Edit**. A missing item says in words what is missing ("Choose at least one server type") and its Edit is the main button. No setting name appears.
3. **What you are waiting for**: the stock cards as today, while settings exist.
4. **Your servers**: the account's servers, the ones the catcher bought marked "caught by the catcher". This moves from Servers and History into one list.
5. **History**, short: the last three searches, with a link to the full History page.
6. **Technical details**, folded, as today.

### 3.2 One editor per checklist item, returning home

Each Edit opens one focused page (the current step pages, kept as they are where they work) with **Save** and **Cancel**; both return to `/` with a notice. The first run still walks the items in order: while the checklist has undone items, Save goes to the next undone one instead of home, so the wizard survives as a path through the same editors, not as a separate thing. The one-page form `/setup` is removed (F8); its address redirects to `/`.

### 3.3 One model for what to buy

The catch list is the stored pair it already is: ordered types with a limit each, and ordered locations. Both are edited in one editor, "What to catch":

- types as a list with up/down/remove buttons and a limit field, the same control as locations today; "Add a type" lists the offered types as buttons, cheapest available first, with the recommendation;
- locations below it with the same control.

On Servers, **Add to catch list** on a row adds its type (at the end, limit = today's price) and, if missing, its location (at the end); the notice says exactly that ("cx23 added; hel1 added to your locations"). Remove removes the type only. The Servers page links to the editor and back.

### 3.4 Selectors instead of dropdowns

- type and location order: up/down buttons (3.3);
- system image: buttons of the offered images, the recommended one first;
- existing server for the project check: buttons with "none";
- time zone: the zone of the browser proposed as a button, plus "UTC" and the zones of the favourite locations; a full list only behind "another zone".

### 3.5 Servers fits the screen

- One sort: header clicks (from #20); the sort chips go.
- Filters folded into a "Filters" panel, with the active ones shown as chips that clear one filter each.
- The catch-list button moves to the first column after the type, so it is never cut off; columns hidden by default on a phone: traffic, CPU kind, created.
- On a phone the rows become cards (type, size, price, places, button) instead of a scrolled table.

### 3.6 Navigation

Tabs: **Catcher** (`/`), **Servers**, **History**. "Settings" as a tab goes away: settings are the checklist. Every page that is not home has a "← Catcher" link. Deep links that exist today (`/setup/step/N`, `/setup/notify`, `/setup/token`) keep working and lead to the same editors.

## 4. Non-goals

- No change to what the catcher buys, its checks, the order logic, the settings record or its validator.
- No new dependency, no client framework; pages still work without script, and the one hashed slider script stays the only script.
- No account system or multi-user view; no change to sign-in.
- History keeps its full page; only a short version joins home.

## 5. Acceptance criteria

1. From `/` every setting is reachable in one click, and every editor's Save and Cancel return to `/` (except the first-run path of 3.2, which goes to the next undone item).
2. No page shows a setting name like `HETZNER_CATCHER_*` to a signed-in user outside "Technical details"; every missing item has a sentence and a link to its editor.
3. There is exactly one editor of types and locations; `/setup` (one page) redirects to `/`; Add on Servers changes the same list, and its notice names the type and any location added.
4. No `<select>` remains in the settings, except the full time-zone list behind "another zone".
5. At 1280 px and at 375 px, `/servers` shows the catch-list button of every row without horizontal scrolling; sorting exists only through headers.
6. Your servers and the catcher's purchases appear in one list on `/`, the purchases marked.
7. While watching, the checklist shows the locked items as read-only with "Pause to change", and Notifications stays editable.
8. `npm run check` passes, `src/` line coverage stays ≥ 90 %, every change has a test; a test walks the first run from an empty catcher to "Ready to start watching" only through links and forms of the pages.
9. Screenshots of home, the editor of what to buy and Servers, at desktop and 375 px, light and dark, are attached to the PR.

## 6. Failure cases

- A Save that fails validation stays on the editor with the message, never returns home silently.
- A Save while the catcher started watching in another tab gets the existing locked answer, with a link home.
- Adding from Servers when the list already has the type changes nothing and says so.
- Too many type × location combinations is shown on the "What to catch" editor (as step 3 does today).

## 7. Delivery in slices

Each slice is a PR that leaves the app working and is deployed after its checks:

1. Home checklist with sentences and Edit links, Save/Cancel return home, "← Catcher" links, tabs renamed (F2, F3, F4, F7).
2. One "What to catch" editor with up/down controls, Servers adds into it, `/setup` removed (F1, F5 part, F8).
3. Selectors for image, existing server and time zone (F5).
4. Servers: one sort, folded filters, button column first, phone cards (F6).
5. Your servers on home (finding F4, criterion 6).

## 8. Verification

- `npm run check` per slice.
- The demo walked from an empty catcher at desktop and 375 px, screenshots in each PR.
- After each deploy: sign in on the live site, open `/`, `/servers`, `/history` and one editor, without saving anything.
