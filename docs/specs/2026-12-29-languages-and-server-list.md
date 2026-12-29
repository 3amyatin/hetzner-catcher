# German and Russian pages, and a list of every server

Status: draft of 2026-12-29, waiting for the owner's approval. Request of the owner, 2026-12-29: "add russian and german languages to the website" and "add servers shop to the website, so I can see the filterable list of possible servers with configurations, locations and prices".

## Summary

Every page of the Worker can be read in English, German or Russian. A new page **Servers** lists every server type of the Hetzner project once per location, with its configuration, its price and whether it can be ordered now, and filters and sorts that list. Both stay without script in any page, as the setup spec decided: filters are an ordinary form that reloads the page.

## Scope

- Languages `en`, `de`, `ru` for everything the pages themselves write: titles, headings, labels, hints, buttons, table headers, confirmations, the answers of the actions (`Answer.message`) and the sign-in page.
- A language switch in the header of every page. The choice is kept in a cookie `lang`; without one, the browser's `Accept-Language` decides; English otherwise.
- A page `/servers`, behind the sign-in, linked from the status page and from the setup form.
- The entry points that issue #10 asks for, because this is the first large task since: `docs/architecture.md`, `docs/decisions/` with the decisions below and those already written in the two earlier specs, boundaries in the README opening, the layout block moved out of `AGENTS.md`.

## Non-goals

- Translated notification messages, log lines, the event list, the stock line of a poll and the error texts of the validator (`loadConfig`) and of the Hetzner API. They stay English. Reason: they are written by `src/catcher.ts`, are shared by messages, logs and tests, and one language there keeps every report comparable; translating them doubles the work for text the owner reads rarely. Reopen if an owner who reads no English uses the tool.
- Translated README and docs.
- Ordering, or changing the settings, from the server list. A row only links to the setup form; the form keeps its rules (no change while armed).
- Script in any page, a new dependency, caching of Hetzner answers.

## Design

**Languages**

- One module `src/i18n.ts`: a table of texts by key, each with `en`, `de`, `ru`, and `t(lang, key, values)` that fills `{name}` placeholders. A test checks that every key has all three languages with the same placeholders, and that no page is rendered with a key that is missing.
- `lang` comes from the request: `?lang=de` sets the cookie (one year, `SameSite=Lax`, `Path=/`) and redirects to the same page without the parameter; otherwise the cookie; otherwise the first of `de`, `ru`, `en` in `Accept-Language`; otherwise `en`. The page sets `<html lang>`.
- Numbers and prices keep the dot as decimal sign in every language. Reason: caps are typed with a dot and the validator accepts only that; two notations on one page invite wrong caps.

**Server list**

- Data: `GET /server_types` and `GET /locations` with the Hetzner token the object holds, saved or from an unfinished setup. Without a token the page says so and links to **Set up**. Two to four requests per load; while armed they share the token's limit with the polls, which leaves ample room at 3600 requests per hour.
- One row per type and location that carries it: name, architecture, CPU (shared or dedicated), cores, memory, disk and its kind, included traffic, net monthly price, hourly price, location with city and country, orderable now, deprecated.
- Filters in a GET form: architecture, CPU, location, at least N cores, at least N GB memory, at least N GB disk, at most a monthly price, only orderable now, show deprecated (off by default). Sort by monthly price (default), cores, memory, disk or name. The URL holds the filters, so a filtered list can be bookmarked.
- The wanted types of the current settings are marked, with their cap. Each row links to the setup form.
- Prices in the currency of the token's account, as the form shows them today.

## Acceptance

1. With `Accept-Language: ru` the sign-in page, the status page, the setup pages and the server list are Russian; with `de` German; `?lang=en` switches to English and stays after a reload.
2. The key test passes, and no rendered page of the tests contains an English-only key in German or Russian except the non-goal texts above.
3. Against the fake Hetzner API the server list shows every type × location, and each filter and sort narrows or orders it as stated; deprecated types appear only on request.
4. Without a token the list links to Set up and makes no Hetzner request.
5. `npm run check` passes with at least 90% of changed lines covered; screenshots of the list and of one German and one Russian page through `npm run demo`.
6. Deployed to the owner's Worker, the list loads with the real token.

## Risks

- Translation quality: German and Russian are written by the agent. The owner reviews them on the deployed pages.
- Page size: a project lists about 30 types in 6 locations, about 180 rows, well inside the Worker's CPU limit; the setup form already reads the same list.
