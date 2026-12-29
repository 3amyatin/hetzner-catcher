# Friendlier pages: design, German and Russian, a server list, saved defaults and history

Status: approved by the owner on 2026-12-29 ("1+2"), with the catch list buttons on the server list; implemented, plan: [2026-12-29-friendlier-pages.md](../plans/2026-12-29-friendlier-pages.md). Requests of the owner, 2026-12-29: "add russian and german languages to the website"; "add servers shop to the website, so I can see the filterable list of possible servers with configurations, locations and prices"; "website is quite ugly and techy. make it more user friendly"; "prefill my default parameters, save them in settings, recall them for new servers"; "keep track of servers bought and searches". Look: [2026-12-29-mockup.html](2026-12-29-mockup.html), made-up data.

## Summary

The pages speak plain language instead of setting names and log lines, and look like the [mockup](2026-12-29-mockup.html): one header with Status, Servers, History and Settings, a status card that says in a sentence what the catcher is doing, one card per wanted type with its locations as coloured chips, and the raw log folded under "Technical details". Settings outlive a purchase except the Hetzner token, so the next search starts filled in. A History page lists every search and every bought server. Every page can be read in English, German or Russian. A new page **Servers** lists every server type of the Hetzner project once per location, with its configuration, its price and whether it can be ordered now, and filters and sorts that list. Both stay without script in any page, as the setup spec decided: filters are an ordinary form that reloads the page.

## Scope

- The redesign of every page: sign-in, status, setup, and the new pages. Plain words on the page: **Start watching** for Arm, **Pause** for Disarm, **Test** for Preflight, **Paid test order** for Rehearsal, **password** for admin key; the setting names (`HETZNER_CATCHER_*`) leave the pages. The README and docs follow the new words.
- Saved defaults: after a purchase only the Hetzner token is deleted; types, caps, locations, image, SSH keys, interval, the notification channel and its secrets stay and fill the form next time. The server name is proposed one higher than the last bought one (`web-2` → `web-3`).
- History, page `/history`: one row per Arm with start, wanted types and caps, end, duration, number of polls and the outcome (bought: name, type, location, price, addresses; paused; stopped with reason), kept in the object's SQLite storage, newest first, never deleted by a purchase.
- Languages `en`, `de`, `ru` for everything the pages themselves write: titles, headings, labels, hints, buttons, table headers, confirmations, the answers of the actions (`Answer.message`) and the sign-in page.
- A language switch in the header of every page. The choice is kept in a cookie `lang`; without one, the browser's `Accept-Language` decides; English otherwise.
- A page `/servers`, behind the sign-in, linked from the status page and from the setup form.
- The entry points that issue #10 asks for, because this is the first large task since: `docs/architecture.md`, `docs/decisions/` with the decisions below and those already written in the two earlier specs, boundaries in the README opening, the layout block moved out of `AGENTS.md`.

## Non-goals

- Translated notification messages, log lines, the event list, the stock line of a poll and the error texts of the validator (`loadConfig`) and of the Hetzner API. They stay English. Reason: they are written by `src/catcher.ts`, are shared by messages, logs and tests, and one language there keeps every report comparable; translating them doubles the work for text the owner reads rarely. Reopen if an owner who reads no English uses the tool.
- Translated README and docs.
- Ordering from the server list, and changing anything there except the catch list.
- Script in any page, a new dependency, caching of Hetzner answers. The mockup has one animated dot; it is CSS.
- History before this change: it starts empty.
- Keeping the Hetzner token after a purchase. Reason: the token can create and delete everything in its project, and a catcher at rest has no use for it; the earlier spec deleted the whole record for that reason, and this keeps that protection for the one secret that spends money. Reopen if the owner wants to arm again without pasting a token.

## Design

**Languages**

- One module `src/i18n.ts`: a table of texts by key, each with `en`, `de`, `ru`, and `t(lang, key, values)` that fills `{name}` placeholders. A test checks that every key has all three languages with the same placeholders, and that no page is rendered with a key that is missing.
- `lang` comes from the request: `?lang=de` sets the cookie (one year, `SameSite=Lax`, `Path=/`) and redirects to the same page without the parameter; otherwise the cookie; otherwise the first of `de`, `ru`, `en` in `Accept-Language`; otherwise `en`. The page sets `<html lang>`.
- Numbers and prices keep the dot as decimal sign in every language. Reason: caps are typed with a dot and the validator accepts only that; two notations on one page invite wrong caps.

**Server list**

- Data: `GET /server_types` and `GET /locations` with the Hetzner token the object holds, saved or from an unfinished setup. Without a token the page says so and links to **Set up**. Two to four requests per load; while armed they share the token's limit with the polls, which leaves ample room at 3600 requests per hour.
- One row per type and location that carries it: name, architecture, CPU (shared or dedicated), cores, memory, disk and its kind, included traffic, net monthly price, hourly price, location with city and country, orderable now, deprecated.
- Filters in a GET form: architecture, CPU, location, at least N cores, at least N GB memory, at least N GB disk, at most a monthly price, only orderable now, show deprecated (off by default). Sort by monthly price (default), cores, memory, disk or name. The URL holds the filters, so a filtered list can be bookmarked.
- The wanted types of the current settings are marked, with their cap. Each row has a button **Add to catch list**, or **Remove** for a type already on it (request of the owner, 2026-12-29). It is a small POST form, no script: it changes the wanted types of the saved settings, then returns to the same filtered list. A new type is added last in the order, with today's highest price of that type rounded up to cents as its cap, as the setup form proposes; the cap is changed in Settings. The button acts on the type, not on the row's location: locations stay a setting of their own, because a catch list per type and location would double what the form and the catcher check. While the catcher is armed the buttons are disabled with "Pause first", as every settings change is; removing the last type is refused, because settings without a type are invalid. Each change is a settings change, so the start checks run again and the channel in force is told, as today.
- Prices in the currency of the token's account, as the form shows them today.

**Saved defaults and history**

- `#settled()` deletes only `HETZNER_CATCHER_TOKEN` from the record. `loadConfig` then reports the missing token as today, and the setup form shows the rest as chosen. **Delete settings** still deletes all.
- A table `runs` (id, armed_at, ended_at, wanted, polls, outcome, result JSON). Arm inserts a row; Disarm, stop and purchase close it. The page reads the last 100.

**Design**

- One stylesheet in `src/page.ts` as today, light and dark, contrast at least WCAG AA. No external font or image: the Worker serves everything itself.
- Status hero: one sentence by phase (idle without settings: "Set up what to buy"; ready: "Ready to start watching"; armed: "Looking for cx33 or cax21 for you"; bought: the server and its address; stopped: the reason in plain words), the four steps Settings, Test, Watching, Server ready, and one main button.

## Acceptance

1. The status page in each phase, the setup form and the new pages look like the mockup in screenshots of `npm run demo`, light and dark, at 375 px and at 1200 px width; no setting name appears on a page.
2. After a purchase the setup form is filled with the last choices and asks only for the token and a server name proposal one higher; History shows the purchase and every earlier Arm.
3. With `Accept-Language: ru` the sign-in page, the status page, the setup pages and the server list are Russian; with `de` German; `?lang=en` switches to English and stays after a reload.
4. The key test passes, and no rendered page of the tests contains an English-only key in German or Russian except the non-goal texts above.
5. Against the fake Hetzner API the server list shows every type × location, and each filter and sort narrows or orders it as stated; deprecated types appear only on request. **Add to catch list** and **Remove** change the saved wanted types and come back to the same filters; they are refused while armed and for the last type.
6. Without a token the list links to Set up and makes no Hetzner request.
7. `npm run check` passes with at least 90% of changed lines covered; screenshots of the list and of one German and one Russian page through `npm run demo`.
8. Deployed to the owner's Worker, the list loads with the real token.

## Risks

- Translation quality: German and Russian are written by the agent. The owner reviews them on the deployed pages.
- Page size: a project lists about 30 types in 6 locations, about 180 rows, well inside the Worker's CPU limit; the setup form already reads the same list.
