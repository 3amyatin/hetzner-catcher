# How hetzner-catcher works

The [README](../README.md) gets you started. This page has the details.

## What it guarantees

- **One server, not two.** Every poll first looks for a server with the target name. A server carrying the label `managed-by=hetzner-catcher` is the catcher's own: it is reported as bought and nothing is ordered. A server with that name and without the label stops the catcher. This check needs no local state, so a lost answer, a crash or an alarm delivered twice cannot lead to a second order.
- **Never above your cap.** The price is read from the API in every poll. A type above its cap is not ordered. The first time in an Arm that one is in stock above its cap, you get one message with its price and keep waiting; when every wanted type is above its cap, the catcher stops and says so.
- **A purchase is never reported as "no order".** The purchase message is sent before the result is stored, and before stopping on any error the catcher looks for its own server once more.
- **Out of stock is not an error.** `412 resource_unavailable` and `422 placement_error` move on to the next type and location in the same poll.
- **One way to fail.** Network errors, `5xx`, `429`, `conflict` and `locked` are retried at the next poll. Any other refusal stops the catcher with one message. There are no fallbacks and no silent retries of an order.
- **Secrets stay secret.** The API token and the secrets of your notification channel are stored in one place, the settings record in the Worker's Durable Object, and never reach a log line, a message, the stored state of the catcher or a page; an unexpected error is reported by its class name only.
- **Nothing happens without you.** After a deploy the catcher has no settings and is idle. It polls only after you pressed Arm on the status page, and a request without a valid session never reaches the catcher.

What it cannot guarantee: that Hetzner has stock, and that the order arrives first. It can only be quick.

## How it runs

One Worker serves the status page. One [Durable Object](https://developers.cloudflare.com/durable-objects/) keeps the state and is its own scheduler: an alarm runs one poll and sets the next alarm. A cron trigger every five minutes only restarts an alarm that got lost.

A poll without stock costs two Hetzner requests: the lookup of the server name and the list of server types. Hetzner allows 3600 requests per hour and project; the catcher uses at most half of that: after every poll it waits the configured interval or two seconds per request it made, whichever is longer.

Free plan of Cloudflare Workers, as documented on 2026-12-01: 100,000 Durable Object requests and 100,000 stored rows per day, 10 ms of CPU and 50 outgoing requests per invocation. A poll every 15 seconds needs 5,760 alarms and about 11,500 row writes per day. Because of the limit of 50 outgoing requests, the create action of the new server and the rehearsal are followed over several alarms instead of in one long loop.

## Settings

The Worker itself has one setting, the secret `HETZNER_CATCHER_ADMIN_KEY`: your password for the status page, at least 24 characters without spaces. Everything else is entered on the status page under **Set up**, and the Worker keeps it in its Durable Object.

The setup has two steps. First the Hetzner API token: it is checked with one read request and stored only when Hetzner accepts it. Then one form, filled with what your project has:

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
- The settings can change only while the catcher is at rest: not while it is armed, during a rehearsal or while a create action is followed.
- When settings are saved, the notification channel that was in force before gets one message, "the settings were changed on the status page". It is your signal if somebody else holds the admin key.
- **Delete settings** removes all of them, the token included. The Worker does the same on its own once a purchase is settled, so a second catch needs the setup again.

Coming from a version that kept its settings as secrets of the Worker: disarm, deploy, run the setup, then delete the old secrets. The status page names each one that is left, and nothing can be armed until they are gone.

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

- **Above the cap.** A wanted type in stock above its cap is told at once, and again every few hours while it stays in stock (**Hours between reminders**, default 1). An offer is told at most once per that period, even when it flaps in and out of stock; with 0 it is told once per Arm. An offer in a new location is told at once. Nothing is ordered: to take it, disarm, raise the cap and arm again.
- **Gone.** An offer that was in stock at the last poll and is not anymore is told, within the cap or above it, at most once per reminder period. Within the cap this means Hetzner refused the order as out of stock.

While armed, the catcher sends a daily report at the time of day you set, 08:00 by default, in the time zone you chose; the first one goes at the first such time after the Arm. It says how long the catcher has run, how many polls it made, what Hetzner offers now and whether the last poll failed. A report that cannot be delivered waits for the next day. Before the first save the setup proposes the time zone Cloudflare reports for your browser, because the pages run no scripts that could read it from the browser itself; afterwards an empty zone means UTC. A time that the clock skips at a change to daylight saving time counts right after the gap, and one that it repeats counts at its first occurrence. It is on by default; untick it under **Set up** to switch it off.

## The buttons

1. **Preflight** checks, read-only, that the token works, the currency fits, the SSH keys, the types and the image exist, and that your notification channel delivers a test message.
2. **Rehearsal** is optional and costs a few cents: it orders the cheapest type of the same kind through the real order path as `hetzner-catcher-rehearsal`, follows its create action and deletes it. It never deletes a server that does not carry the label. If the deletion fails, a message names the server.
3. **Arm**. The catcher repeats the checks, sends "armed" through your notification channel and polls. If the checks fail or the message cannot be delivered, it stops before the first poll. The status page shows the stock per type and location, and refreshes itself.
4. When a type is in stock, you get a message with the type, the location, the id, the addresses and the price, and a second one with the outcome of the create action. The catcher has then stopped.
5. **Clean up**: `npx wrangler delete`, and revoke the API token in the Hetzner console.

**Disarm** stops the polling: a poll that is running sends no order any more, and only an order that was already on its way to Hetzner still counts. **Forget** returns a stopped or finished catcher to idle; if the bought server still exists, the next Arm finds it and stops again.

## Limits and advice

- The catcher buys one server per deployment. For a second one, deploy a second Worker under another name.
- A stranger who finds the address of your Worker cannot reach the catcher, but can use up the Worker's free requests of the day (100,000). Put [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/) in front of the Worker if that worries you; it adds a sign-in by e-mail code.
- The sign-in is one shared admin key, kept in a signed cookie for 12 hours. Whoever has it decides what is bought: see [Security](../SECURITY.md).
- Cloudflare delivers alarms at least once and may delay them. Expect the configured interval as a minimum, not as a promise.
- One invocation may make 50 outgoing requests. The settings therefore allow at most 24 combinations of type and location, and at most 6 SSH keys.

## Try it without any account

```bash
npm install
npm run demo
```

This runs the same Worker on your machine against a fake Hetzner. Open <http://localhost:8787>, sign in with the admin key from [demo/wrangler.jsonc](../demo/wrangler.jsonc) and press Set up: any token is accepted. Then press Arm: stock of `cax31` appears after a few polls, and nothing leaves your machine.

## Development

```bash
npm install     # dependencies and generated types
npm run check   # lint, type check, tests with coverage, build
```

The logic in [src/catcher.ts](../src/catcher.ts) takes its HTTP transport as an argument. The tests run it, the Durable Object and the Worker inside the Workers runtime against the fake in [test/fake-cloud.ts](../test/fake-cloud.ts). The deployed Worker has no dependencies; development has six, all in `package.json`. See [AGENTS.md](../AGENTS.md) for the layout and [specs](specs) for the design.
