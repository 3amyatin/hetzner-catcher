# How hetzner-catcher works

The [README](../README.md) gets you started. This page has the details.

## What it guarantees

- **One server, not two.** Every poll first looks for a server with the target name. A server carrying the label `managed-by=hetzner-catcher` is the catcher's own: it is reported as bought and nothing is ordered. A server with that name and without the label stops the catcher. This check needs no local state, so a lost answer, a crash or an alarm delivered twice cannot lead to a second order.
- **Never above your cap.** The price is read from the API in every poll. A type above its cap is not ordered. The first time in a search that one is in stock above its cap, you get one message with its price and keep waiting; when every wanted type is above its cap, the catcher stops and says so.
- **A purchase is never reported as "no order".** The purchase message is sent before the result is stored, and before stopping on any error the catcher looks for its own server once more.
- **Out of stock is not an error.** `412 resource_unavailable` and `422 placement_error` move on to the next type and location in the same poll.
- **One way to fail.** Network errors, `5xx`, `429`, `conflict` and `locked` are retried at the next poll. Any other refusal stops the catcher with one message. There are no fallbacks and no silent retries of an order.
- **Secrets stay secret.** The API token and the secrets of your notification channel are stored in one place, the settings record in the Worker's Durable Object, and never reach a log line, a message, the stored state of the catcher or a page; an unexpected error is reported by its class name only.
- **Nothing happens without you.** After a deploy the catcher has no settings and is idle. It polls only after you pressed **Start watching** on the status page, and a request without a valid session never reaches the catcher.

What it cannot guarantee: that Hetzner has stock, and that the order arrives first. It can only be quick.

## How it runs

One Worker and one Durable Object on the free plan of Cloudflare Workers: see [Architecture](architecture.md).

## Settings

The Worker itself needs one setting, the secret `HETZNER_CATCHER_ADMIN_KEY`: your password for the status page, at least 24 characters without spaces. Optional Worker secrets add a sign-in through OpenID Connect or Cloudflare Access and a heartbeat URL: see [the README](../README.md#your-own-address-sign-in-and-monitoring). Everything else is entered from the **Catcher** page, and the Worker keeps it in its Durable Object.

The Catcher page shows every setting as a checklist: the Hetzner token, what to catch, the new server, notifications, checks and reports, then the free test and the start. Each item says in a sentence what is set, and its **Edit** opens one editor, with links to where a value comes from and a recommended choice. Save keeps only that editor's settings and returns to the Catcher page; on a first run it leads to the next item that is not done. While the catcher watches, every item but the notifications is locked until you pause. The token is checked with one read request and stored only when Hetzner accepts it. The editors propose:

- **What to catch:** the server types with their limits and the locations, both as ordered lists with Up, Down and Remove; the first of each is tried first. A new type starts at today's price, the cheapest in stock is recommended, and the locations near you, by the time zone Cloudflare reports for your browser, are marked. The buttons change the page, not the settings: Save keeps the lists. **Add to catch list** on the Servers page adds the row's type at the end and its location if it is missing.
- **The new server:** the newest Ubuntu with long-term support, chosen with buttons like the server of the project check.
- **Notifications:** Pushover, when a purchase should wake you.
- **Checks and reports:** a check every 15 seconds.

The fields, on either page, filled with what your project has:

| Field                        | Required | Meaning                                                                                                       |
| ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| Name                         | yes      | Name of the server to buy, a lowercase hostname                                                               |
| Types and highest prices     | yes      | Wanted types in order of preference, each with its cap, net per month in the currency of your Hetzner account |
| Locations                    | yes      | Wanted locations in order of preference                                                                       |
| System image                 | yes      | For example `ubuntu-24.04`                                                                                    |
| SSH keys                     | yes      | Keys of the project, at most 6                                                                                |
| How you are told             | yes      | Telegram, ntfy, Pushover, e-mail or not at all. See [Notifications](#notifications)                           |
| A server that already exists | no       | Proves before every start that the token belongs to the project you have in mind                              |
| Seconds between polls        | no       | 4 to 3600. Default 15                                                                                         |
| Daily report                 | no       | On by default. See [Notifications](#notifications)                                                            |
| Time of the daily report     | no       | A time of day and a time zone. Default 08:00; the zone is proposed from where your browser is, else UTC       |
| Server details in messages   | no       | On by default: a type is named with its cores, memory, disk and architecture                                  |
| Hours between reminders      | no       | 0 to 168. Default 1. See [Notifications](#notifications)                                                      |
| Cloud-init user data         | no       | At most 32 KiB                                                                                                |

The order contains the name, the type, the location, the image, the SSH keys, the user data and the label `managed-by=hetzner-catcher`; the server is started after creation and gets a Primary IPv4, which Hetzner bills on top of the price. Types are tried in the order given, each in every location in the order given.

- The form proposes the price of today, rounded up to cents, as the cap of each type. Nothing is stored before you save, and saving orders nothing.
- A missing or malformed setting is listed on the status page and blocks every action until it is corrected.
- A secret is never shown again: its field stays empty and says "set". Leave it empty to keep the stored value.
- The settings can change only while the catcher is at rest: not while it watches, during a paid test order or while a create action is followed. **Servers** adds a type to the list or removes one at the same times only; an added type gets today's price as its limit, and the row's location joins your locations if it is missing.
- The notifications are the exception: their step can change them while the catcher watches, though not while an order is followed. The new channel gets one test message first, and nothing changes when it fails, so a search never goes on with a channel that does not reach you. The start checks that already passed stay passed.
- When settings are saved, the notification channel that was in force before gets one message, "the settings were changed on the status page". It is your signal if somebody else holds the admin key.
- **Delete settings** removes all of them, the token included. Once a purchase is settled the Worker deletes the token on its own and keeps the rest, so a second catch needs only a new token.

Coming from a version that kept its settings as secrets of the Worker: pause, deploy, run the setup, then delete the old secrets. The status page names each one that is left, and nothing can start until they are gone.

## Notifications

Exactly one channel is used. There is no fallback from one to another: when the chosen channel does not deliver the "armed" message, the catcher stops before the first poll. Only the settings of the chosen channel are read.

| Channel  | The setup asks for                                                                        |
| -------- | ----------------------------------------------------------------------------------------- |
| Telegram | the token of your bot and the chat it writes to (a number, or `@channelname`)             |
| ntfy     | the https address of one topic, and optionally the access token of your ntfy account      |
| Pushover | the API token of a Pushover application and your user key                                 |
| E-mail   | a Cloudflare API token, your Cloudflare account id, a sender address and your own address |
| None     | nothing                                                                                   |

- **Telegram.** Create a bot with [@BotFather](https://t.me/BotFather) and send it a message first, or it may not write to you. **Find my chat** then fills in the chat of that message.
- **ntfy.** Install the app and subscribe to a topic with a long random name. The setup proposes one; subscribe to it before you save, because no page shows it again. The name is the only protection: whoever knows it reads your messages, which hold the addresses of the new server. A public ntfy server limits anonymous senders by their network address, and Workers share theirs with others; with an ntfy account, set the access token.
- **Pushover.** Install the [Pushover](https://pushover.net) app, [create an application](https://pushover.net/apps/build) for its API token, and copy your user key from the dashboard. Both are 30 letters and digits. The first line of a message is its title, and the catcher shortens a title to 250 and a message to 1024 characters. Pushover is a one-time purchase per platform after a 30-day trial.
- **E-mail.** It is sent by [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/), which is in beta. Your domain must use Cloudflare DNS and be onboarded in the dashboard under Email Service; the sender is an address on that domain. On the Workers Free plan Cloudflare delivers only to verified destination addresses of your account. The API token needs the permission "Email Sending: Edit". The first line of a message is the subject.
- **None.** Nothing is sent. The status page is the only place where you see a purchase or a stop, so look at it.

While armed, the catcher tells you about stock it does not order:

- **Above the cap.** A wanted type in stock above its cap is told at once, and again every few hours while it stays in stock (**Hours between reminders**, default 1). An offer is told at most once per that period, even when it flaps in and out of stock; with 0 it is told once per search. An offer in a new location is told at once. Nothing is ordered: to take it, pause, raise the limit and start watching again.
- **Gone.** An offer that was in stock at the last poll and is not anymore is told, within the cap or above it, at most once per reminder period. Within the cap this means Hetzner refused the order as out of stock.

While armed, the catcher sends a daily report at the time of day you set, 08:00 by default, in the time zone you chose; the first one goes at the first such time after the start. It says how long the catcher has run, how many polls it made, what Hetzner offers now and whether the last poll failed. A report that cannot be delivered waits for the next day. Before the first save the editor proposes the time zone Cloudflare reports for your browser, because the pages run no scripts that could read it from the browser itself; afterwards UTC is the zone unless you chose another. The zones of your locations are offered as buttons too, and every other zone is behind **Another zone**. A time that the clock skips at a change to daylight saving time counts right after the gap, and one that it repeats counts at its first occurrence. It is on by default; untick it under **Checks and reports** to switch it off.

## The pages

- **Catcher** is home: the checklist of settings, what you are waiting for, **Your servers** and the last three searches. Your servers are the servers of the Hetzner project, the ones the catcher bought marked "caught by the catcher"; they are read with two GET requests when the page opens, never while a search runs. After a purchase, when the token is deleted, the purchases are shown from the history.
- **Servers** lists every type in every location with its price. A click on a column heading sorts by it, a second click turns it over; on a phone the headings become a row of sort chips and the rows become cards. The filters and the column switches are folded into one panel, and each filter in force shows as a chip that clears it.
- **History** keeps the bought servers and every search.

## The buttons

1. **Test** checks, read-only, that the token works, the currency fits, the SSH keys, the types and the image exist, and that your notification channel delivers a test message.
2. **Paid test order** is optional and costs a few cents: it orders the cheapest type of the same kind through the real order path as `hetzner-catcher-rehearsal`, follows its create action and deletes it. It never deletes a server that does not carry the label. If the deletion fails, a message names the server.
3. **Start watching**. The catcher repeats the checks, sends "armed" through your notification channel and polls. If the checks fail or the message cannot be delivered, it stops before the first poll. The status page shows the stock per type and location, and refreshes itself.
4. When a type is in stock, you get a message with the type, the location, the id, the addresses and the price, and a second one with the outcome of the create action. The catcher has then stopped.
5. **Clean up**: `npx wrangler delete`, and revoke the API token in the Hetzner console.

**Pause** stops the polling: a poll that is running sends no order any more, and only an order that was already on its way to Hetzner still counts. **Start a new search** returns a stopped or finished catcher to idle; if the bought server still exists, the next start finds it and stops again. After a purchase only the Hetzner token is deleted: the form of the next search is filled with your last choices and proposes the next server name (`web-2` after `web-1`). **History** shows the servers the catcher bought, each with its type, location, price and addresses, and below them every search with its outcome. The log under **Technical details** is split the same way: the checks and stock of the searches, and apart from them the orders, new servers and paid test orders. The Worker log marks each line `search:` or `purchase:`. **Servers** shows the servers your project has now, then every type Hetzner offers, filtered with selectors and stepped sliders. A click on a column header sorts the offers by it, a second click the other way round; the last column sorts by the catch list. **Columns** hides or shows each column but the type and its button. **Selected first**, on unless you turn it off, keeps the types on your catch list above the rest, whatever the sort but the one by the catch list itself. Filters, sort, columns and this switch are in the address of the page, so a bookmark keeps them; nothing is stored. **Clear selection**, after ticking its box, empties the catch list; the catcher cannot start again until you add a type, and like every change of the settings it works only while the catcher is at rest.

## Limits and advice

- The catcher buys one server per deployment. For a second one, deploy a second Worker under another name.
- A stranger who finds the address of your Worker cannot reach the catcher, but can use up the Worker's free requests of the day (100,000), and through `/healthz` the free requests of the Durable Object. Put [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/) in front of the Worker if that worries you; it adds a sign-in by e-mail code.
- The sign-in is one shared admin key, or your identity provider, kept in a signed cookie for 12 hours. Whoever signs in decides what is bought: see [Security](../SECURITY.md).
- Cloudflare delivers alarms at least once and may delay them. Expect the configured interval as a minimum, not as a promise.
- One invocation may make 50 outgoing requests. The settings therefore allow at most 24 combinations of type and location, and at most 6 SSH keys.

## Try it without any account

```bash
npm install
npm run demo
```

This runs the same Worker on your machine against a fake Hetzner. Open <http://localhost:8787>, sign in with the admin key from [demo/wrangler.jsonc](../demo/wrangler.jsonc) and press Set up: any token is accepted. Then press Start watching: stock of `cax31` appears after a few polls, and nothing leaves your machine.

## Development

```bash
npm install     # dependencies and generated types
npm run check   # lint, type check, tests with coverage, build
```

The logic in [src/catcher.ts](../src/catcher.ts) takes its HTTP transport as an argument. The tests run it, the Durable Object and the Worker inside the Workers runtime against the fake in [test/fake-cloud.ts](../test/fake-cloud.ts). The deployed Worker has no dependencies; development has six, all in `package.json`. See [AGENTS.md](../AGENTS.md) for the layout and [specs](specs) for the design.
