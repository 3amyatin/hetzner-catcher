# Architecture

How hetzner-catcher is built now. What it does: [README](../README.md); every setting and guarantee: [How it works](how-it-works.md); why it is built this way: [decisions](decisions/).

## Runtime

One Worker serves the pages. One [Durable Object](https://developers.cloudflare.com/durable-objects/), `Catcher`, keeps the settings and the state and is its own scheduler: an alarm runs one poll and sets the next alarm. A cron trigger every five minutes only restarts an alarm that got lost, then requests the optional heartbeat URL. See [the platform decision](decisions/2026-12-01-cloudflare-workers.md).

A poll without stock costs two Hetzner requests: the lookup of the server name and the list of server types. Hetzner allows 3600 requests per hour and project; the catcher uses at most half of that: after every poll it waits the configured interval or two seconds per request it made, whichever is longer.

Free plan of Cloudflare Workers, as documented on 2026-12-01: 100,000 Durable Object requests and 100,000 stored rows per day, 10 ms of CPU and 50 outgoing requests per invocation. A poll every 15 seconds needs 5,760 alarms and about 11,500 row writes per day. Because of the limit of 50 outgoing requests, the create action of the new server and the paid test order are followed over several alarms instead of in one long loop.

## Storage of the Durable Object

- `settings` (key-value): the one settings record, keys `HETZNER_CATCHER_*`, the Hetzner token included. [Why](decisions/2026-12-02-settings-in-the-durable-object.md). After a purchase only the token is deleted: [why](decisions/2026-12-29-keep-settings-after-a-purchase.md).
- `state` (key-value): phase (idle, armed, stopped, bought), the current run, the stock picture, the last report, the job of a paid test order.
- `events` (SQLite): the log lines shown under "Technical details", each with its kind (`search` or `purchase`) and its run. Each kind keeps its own latest lines, so the polls of a long search never push a purchase out.
- `runs` (SQLite): one row per search, written whenever the state changes: when it started, what it looked for, how many checks, how it ended, and the bought server. Shown on the page History.

## Code

- `src/catcher.ts`: all the logic. It takes its HTTP transport, sleep and log as arguments and knows nothing about Cloudflare.
- `src/object.ts`: the Durable Object. Its RPC methods answer with an English `message` and the same words as `say`, phrases the pages translate.
- `src/index.ts`: the Worker. Sign-in, the language cookie, routes, `/healthz`, the cron trigger and its heartbeat.
- `src/auth.ts`: the optional sign-in through OpenID Connect or Cloudflare Access and the heartbeat URL, read from the Worker secrets. [Why](decisions/2026-12-30-sign-in-through-a-provider.md).
- `src/page.ts`: the server-rendered pages: Catcher (the checklist of settings, the stock, the project's servers and the last searches), Servers, History, and one editor per checklist item. Filters, sliders and buttons are plain links and forms; one script, admitted by its hash, lets the sliders be dragged ([decision](decisions/2026-12-30-draggable-sliders.md)).
- `src/i18n.ts`: the texts of the pages in English, German and Russian, looked up by the English wording. [Why](decisions/2026-12-29-texts-keyed-by-english.md).
- `src/wizard.ts`: what the setup and the server list read from Hetzner, with GET requests only, and how a posted form becomes the stored settings.
- `src/runtime.ts`: fetch, sleep and clock, replaceable by the tests and the demo.
- `test/`: the fake Hetzner Cloud and notification services, and the tests. They run inside the Workers runtime.
- `demo/`: the same Worker against the fake, for `npm run demo`.
