# hetzner-catcher on Cloudflare Workers

Status: approved by the owner on 2026-12-01 (direction and scope as summarised in the session; licence MIT). Replaces the Python and systemd design of 2026-11-30, which stays in the history.

## Outcome

Anyone with a Hetzner Cloud project and a free Cloudflare account deploys one Worker, describes the one server they want, and watches a status page until the Worker has bought exactly that server once and reported it by Telegram. No server of their own, no cost. The repository is ready to be made public; that step is a separate decision.

## Why Cloudflare

Checked against the official documentation on 2026-12-01, Workers Free plan: Durable Objects are available (SQLite storage), 100,000 Durable Object requests per day including alarm invocations, 100,000 rows written per day, 13,000 GB-s per day, 50 subrequests and 10 ms CPU per invocation. A poll every 15 s needs 5,760 alarms and about 11,500 row writes per day. Nothing pauses from inactivity. Rejected: GitHub Actions (terms, 5 min schedule), Supabase (free projects pause), Convex (hard caps, card unknown), Fly.io (card), Google Apps Script (90 min of triggers per day), Deno Deploy and Val Town (announced shutdown).

## Design

- One implementation, TypeScript, one Worker with one Durable Object `Catcher`. No Python version, no external scheduler.
- The object schedules itself: an alarm runs one poll and sets the next alarm. Cloudflare runs one `alarm()` at a time per object; alarms are delivered at least once, which the duplicate guard below makes safe. A cron trigger every 5 minutes only checks that an armed object still has an alarm.
- The core logic (`src/catcher.ts`) takes its HTTP transport, clock and sleep as arguments, so every behaviour is tested against a fake Hetzner and Telegram.
- States: `idle` after deploy, `armed` while polling, `bought`, `stopped`. Nothing is ordered before the operator presses Arm.
- Status page served by the same Worker: state, last poll, a table of type by location (orderable, price, cap), counters, recent events, and the buttons Preflight, Arm, Disarm, Forget and Rehearsal. Sign-in with an admin key the operator chose at deploy; requests without a valid session never reach the Durable Object, so a stranger hammering the URL cannot use up the polling quota. Putting Cloudflare Access (e-mail one-time codes) in front is documented as an option.

## Behaviour carried over unchanged

- Duplicate guard without local state: every poll first looks up the target server name. A server labelled `managed-by=hetzner-catcher` is adopted and reported as bought; a namesake without the label stops the catcher.
- The price is read from the API in every poll; a type above its cap is never ordered; every wanted type above its cap stops the catcher.
- `412 resource_unavailable` and `422 placement_error` move on to the next candidate in the same poll.
- The purchase message is sent before the result is recorded.
- A lost or malformed order answer is never reported as "no order".
- Network errors, 5xx, `429`, `conflict`, `locked` are retried at the next poll; any other refusal stops with one message; an unexpected error stops with its class name only.
- The paid rehearsal orders and deletes the cheapest matching type and never deletes a server without the label.
- Secrets never reach a log line, a message, the stored state or the status page.
- Single path, fail fast, no fallback values.

## Configuration

Superseded on 2026-12-02 by [the setup in the browser](2026-12-02-web-setup.md): the settings are stored by the Worker, and only the admin key is a Worker secret. The rules of each setting below still hold.

All settings are Worker variables or secrets named `HETZNER_CATCHER_*`; there is no file. Unknown `HETZNER_CATCHER_*` names, missing required values and malformed values are errors that the status page lists and that block every action. A blank optional value counts as unset.

| Setting                       | Name (prefix omitted)              | Required          | Rule                                                       |
| ----------------------------- | ---------------------------------- | ----------------- | ---------------------------------------------------------- |
| Hetzner API token             | `HCLOUD_TOKEN`                     | yes               | secret; printable, no whitespace                           |
| Telegram bot token            | `TELEGRAM_BOT_TOKEN`               | yes               | secret                                                     |
| Telegram chat id              | `TELEGRAM_CHAT_ID`                 | yes               | number or `@name`                                          |
| Admin key for the status page | `ADMIN_KEY`                        | yes               | secret, at least 24 characters                             |
| Server name                   | `NAME`                             | yes               | lowercase RFC 1123 hostname, not the rehearsal name        |
| Types with caps, in order     | `TYPES` (`cx43=16.00,cax31=21.00`) | yes               | unique names, positive decimals                            |
| Currency of the caps          | `CURRENCY`                         | yes               | must equal the account currency from `GET /pricing`        |
| Locations, in order           | `LOCATIONS`                        | yes               | unique                                                     |
| Image                         | `IMAGE`                            | yes               |                                                            |
| SSH key names                 | `SSH_KEYS`                         | yes, at least one |                                                            |
| Project marker                | `PROJECT_MARKER`                   | no                | name of an existing server in the intended project         |
| Poll interval, seconds        | `INTERVAL`                         | no, default 15    | 4 to 3600                                                  |
| User data                     | `USER_DATA`                        | no                | secret, cloud-init text; Cloudflare limits a value to 5 KB |

Nothing that decides what is bought has a default.

## Arming and polling

- Arm runs the read-only checks of Preflight (currency, marker, SSH keys, types, locations, image per architecture), then sends one Telegram message "armed". A failed check or an undelivered message stops the catcher before any poll.
- A poll without stock costs 2 Hetzner requests: the name lookup and one `GET /server_types?per_page=50` (further pages are followed).
- Hetzner allows 3600 requests per hour per project. The catcher uses at most half: after every poll it waits the configured interval or 2 s per request made, whichever is longer. Intervals below 4 s are refused.

## Non-goals

More than one notification channel at a time; more than one server; order options beyond name, type, location, image, SSH keys, user data and the label; a Python or self-hosted variant; publishing the repository; any call to the real Hetzner API or any deployment to a Cloudflare account without the owner's explicit go-ahead.

## Acceptance criteria

1. Every behaviour above and every test of the original 48 has a test here, run in the Workers runtime; line coverage of `src/` is at least 90%, enforced in CI.
2. A poll without stock makes exactly 2 Hetzner requests; the wait is never below 2 s per request.
3. No order and no Telegram message can be caused by a request without a valid session.
4. The alarm handler never ends without a next alarm while the state is `armed`.
5. Parsing a server-type list of realistic size stays well below 10 ms CPU, measured locally; the first real deployment confirms it in the Workers logs.
6. `wrangler deploy --dry-run` builds the bundle; lint and type check are clean; CI passes on GitHub.
7. The status page is checked in a browser against the fake API, with screenshots.
8. No private value of the original deployment appears in the tree or in any commit; proven by grep and a secret scan.
9. The README alone lets a stranger deploy, run Preflight and understand the money and token warning.
10. The repository stays private; nothing is deployed or published.

## Decisions made during implementation

- The free plan allows 50 outgoing requests per invocation. The create action of a purchase and the rehearsal are therefore not awaited in one loop: each alarm takes one step (one look at the action every 5 s for up to 5 minutes; one cleanup attempt every 15 s, up to 14) and the state carries the rest.
- A rehearsal stage that is delivered twice does no harm: the order stage adopts a labelled rehearsal server instead of ordering again.
- One wanted type above its cap does not fail the start checks; only all of them above their caps does.
- Arm is possible from `idle` and from `stopped`. Forget returns `stopped` or `bought` to `idle`; an Arm afterwards finds a server that still exists and stops again.
- Arm and Rehearsal need a ticked confirmation box, checked by the Worker too.
- The session is a signed expiry time in a cookie, valid 12 hours, so checking it needs no Durable Object. A post whose `Origin` is not the Worker's own is refused.
- Disarm is checked again right before every order, so a poll that was running at that moment orders nothing. An order already sent still counts.
- The settings allow at most 24 combinations of type and location and at most 6 SSH keys, so that the poll that also runs the start checks stays below 50 outgoing requests.
- The rehearsal cleanup checks the name and the label of every listed server itself before deleting it.
- When the settings become invalid while a create action or a rehearsal is running, the page says so: the action is recorded as unknown, the rehearsal report fails and names the server to look for.
- The owner chooses one notification channel with `HETZNER_CATCHER_NOTIFY`: `telegram`, `ntfy`, `email` (Cloudflare Email Sending over its REST API, so that no binding is needed by those who do not use it) or `none`. This replaces "Telegram is the one notification channel" above. One channel, no fallback; with `none` the start checks send nothing and the status page is the only report.
- _Superseded by [2026-12-02-web-setup.md](2026-12-02-web-setup.md): the settings live in the Durable Object and the wizard is gone._ The settings file is `.env`, with `.env.example` as its template, instead of Wrangler's own `.dev.vars`: `wrangler secret bulk` and `wrangler dev` read both, and `.env` is the name people know.
- _Superseded by [2026-12-02-web-setup.md](2026-12-02-web-setup.md): the settings live in the Durable Object and the wizard is gone._ `npm run setup` is a terminal wizard that reads types, prices, SSH keys and servers from the Hetzner project and writes `.env`. It only reads, and it checks its answers with the same `loadConfig` as the Worker. It runs in Node.js without a build, so `src/` keeps to erasable TypeScript syntax. A value with a quote, a dollar sign or a line break is refused, because Wrangler expands `$NAME` in a `.env` file.
- Published on 2026-12-02 as a new repository that starts with one commit, which replaces criterion 10; the development history stays in a private archive.
- Follow-ups are tracked as GitHub issues, not here.
