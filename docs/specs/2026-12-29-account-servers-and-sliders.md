# Your servers, bought servers apart from searches, slider filters, a setup wizard, a custom domain with sign-in

Status: approved by the owner on 2026-12-30 (parts A and B, with both deploys). Requests of the owner, 2026-12-29: "prefill my current notifications settings for me on the website"; "separate in ux and logs the servers I have already bought and the new searches, it must be clearly seen"; "for servers list: make UX nicer - not dropdowns, but sliders and selectors; add which servers my account already has now".

## Summary

The Servers page opens with **Your servers now**: the servers that the Hetzner project holds at this moment, read with the stored token. Its filters become one-click chip rows and stepped sliders made of links, so a click filters at once and no **Show** button is needed. History shows **Bought servers** and **Searches** as two separate cards, and every log line says whether it belongs to a search or to a purchase, so the two never mix. The settings become a step-by-step wizard with guidance and recommendations, and the notification channel can change while the catcher is watching.

## Scope

- **Your servers now**, on `/servers` above the offers: name, type, location and city, status (running, off, starting), IPv4, the monthly price of its type in that location, and the date it was created, newest first. Source: `GET /servers` of the Hetzner API with the stored token, read only. Each offer row whose type the project already runs says "you have 2". With no token the card asks for one, as the offers do. If the read fails, the card shows the reason and the offers still show.
- **Filters without dropdowns**, still without script:
  - selectors (a row of chips, one is chosen): processor (any, x86, Arm), CPU (any, shared, dedicated), location (any, then one chip per location with its city), sort (price, cores, memory, disk, name);
  - stepped sliders (a track of steps, the chosen step and everything above it are filled): cores at least (any, 2, 4, 8, 16, 32, 48), memory at least (any, 2, 4, 8, 16, 32, 64, 128, 192 GB), disk at least (any, 40, 80, 160, 240, 360, 600 GB), price at most (any, 5, 10, 20, 40, 80, 160, 320 per month);
  - switches: available now, show outdated.
    Every chip and step is a link to the same page with that one filter changed and the others kept, so one click applies it. A **Reset filters** link clears them all. The query string keeps its names, so old links still work. Steps that no offer reaches are not shown.
- **History in two cards**: **Bought servers** (one card per purchase: name, type, location, price, IPv4 and IPv6, when, and which search bought it; the paid test order is not a purchase and is not listed) and **Searches** (the present table: started, looking for, took, checks, result). The Result column of a search that bought links to its server in the first card.
- **Logs apart**: every event line is stored with its kind, `search` or `purchase` (ordering, creating, settling, deleting the paid test server), and its search number. On the status page the technical details show two lists, **Searches: checks and stock** and **Purchases: orders, new servers, paid test orders**. Purchase lines also go to the Worker log with the prefix `purchase:`, search lines with `search:`.
- **Notifications while watching**: a page `/setup/notify`, step 5 of the wizard, with only the channel choice and its fields, the same fields as in the full form. It works in every phase except while an order is running. Saving sends one test message on the new channel first and saves only when it arrives; then the old channel is told, as the full form does. The full settings form stays locked while watching, as now.
- **Prefill from the owner's own secrets** is a command of one deployment, not of the open-source tool: it lives with that deployment's infrastructure, outside this repository, and saves the owner's keys through `/setup/notify`. Moved out on 2026-12-30 by the agent (Claude Code, Opus 5.5), unconfirmed: it names the owner's secret store, which the public repository must not hold.
- Texts in en, de and ru, tests for each change, README and `docs/how-it-works.md` updated.

### Part A, continued: the setup wizard

- **Settings become a wizard**, one step per page with a progress bar, **Back** and **Next**, each step saved as it is left, so the owner can stop and come back: 1 Hetzner token, 2 What to catch, 3 Favourite locations, 4 The new server, 5 Notifications, 6 Checks and reports, 7 Test, 8 Start watching. The one long form stays reachable as **All settings on one page** for a quick change.
- Every step says in two or three sentences what it is for, links the exact Hetzner, Pushover, ntfy, Telegram or Cloudflare page where a value comes from, and marks one choice **Recommended** with its reason: for a type, the cheapest one in stock now, else the cheapest (the wizard asks no cores or memory, so "cheapest with the size asked for" had nothing to go by; decided 2026-12-30 by the agent, unconfirmed); for the image, the newest Ubuntu LTS; for notifications, Pushover when the owner wants to be woken; for the interval, 15 seconds; for locations, the ones in the network zone of the browser's time zone.
- **Favourite locations, an ordered list**: the step shows the chosen locations in order with city and country, each with Up, Down and Remove buttons (no script), and below them the others to add. The catcher already buys in that order for every wanted type, so a type added from the Servers page is tried in the favourite locations without a setting of its own.
- Values never shown again: a saved secret field says "saved" and stays empty, as now.

### Part B: custom domain and sign-in

- **Custom domain**, documented for every self-hoster in the README: a Workers custom domain added in the Cloudflare dashboard or with `wrangler deploy --domain`, not in `wrangler.jsonc`, so the repository names no domain. The `workers.dev` address can be turned off once the domain answers.
- **Optional sign-in through an identity provider**, in front of the admin key, generic in the code: OpenID Connect with issuer, client id, client secret and the one allowed subject or e-mail, all four as Worker secrets; or Cloudflare Access, with the team domain and audience tag as secrets, checked by verifying the `Cf-Access-Jwt-Assertion` token. Without these secrets the admin key works as now. With them, the admin key page is replaced by the provider's sign-in. The repository holds no issuer, domain or account of the owner.
- **`/healthz`**: answers 200 when the Durable Object answers, for an outside check. A deployment's own domain, identity provider, monitoring and backups are recorded with that deployment's infrastructure, not here.

## Non-goals

- Changing or deleting the project's servers from the page. The list only reads.
- Script in a page, a new dependency. Sliders that can be dragged need script; a stepped slider made of links reads the same and filters in one click.
- Several notification channels at once.
- A provider other than OIDC or Cloudflare Access; several allowed users.
- Moving old log lines into kinds: lines from before the change show under **This search** without a kind.

## Acceptance criteria

1. With a token, `/servers` shows **Your servers now** with every server of the fake project, and an offer row of a type the project runs says how many it has. Without a token, and when `GET /servers` fails, the page says why and the offers still show.
2. The servers page has no `<select>` and no Show button; every chip and slider step is a link whose query changes only its own filter; the filtered result equals the result of the same query string before the change.
3. History has a **Bought servers** card that lists bought servers only and a **Searches** card that lists every search; a bought search links to its server.
4. The status page shows search lines and purchase lines in separate lists; the Worker log lines start with `search:` or `purchase:`.
5. While watching, `/setup/notify` sends one test message on the new channel, saves the channel only when it arrives, tells the old one, and the search goes on with its checks undisturbed; `/setup` itself stays locked.
6. The settings wizard walks through the eight steps with Back and Next, keeps each step when left, links a source for every value it asks for, and marks one recommended choice where there is one; favourite locations can be put in order and removed without script.
7. Part B: with the OIDC secrets set, `/` sends a stranger to the provider and admits only the allowed subject; with the Access secrets set, a request without a valid Access token is refused; without either, the admin key works as before. `/healthz` answers 200.
8. `npm run check` passes; changed code stays at 90 % line coverage or more.

## Failure cases

- `GET /servers` refused (token without read rights, rate limit): the card says so, nothing else breaks.
- The notify form posted while an order runs: refused with "An order is running; try again in a minute."
- The test message on the new channel fails: nothing is saved and the page says so, so a search never goes on with a channel that does not reach the owner. Changed on 2026-12-30 by the agent (Claude Code, Opus 5.5), unconfirmed: saving a channel that was just shown not to work would leave a running search silent.

## Verification

Tests with the fake Hetzner and the fake notification services; the demo (`npm run demo`) with screenshots of the wizard, Servers, History and Status on desktop and at 375 px in light and dark; after the deploy, the live catcher checked through a signed-in session.

## Decided

- Admin key: the owner chose a new key, kept in the owner's secret store, 2026-12-29.
