# How hetzner-catcher works

The [README](../README.md) gets you started. This page has the details.

## What it guarantees

- **One server, not two.** Every poll first looks for a server with the target name. A server carrying the label `managed-by=hetzner-catcher` is the catcher's own: it is reported as bought and nothing is ordered. A server with that name and without the label stops the catcher. This check needs no local state, so a lost answer, a crash or an alarm delivered twice cannot lead to a second order.
- **Never above your cap.** The price is read from the API in every poll. A type above its cap is not ordered; when every wanted type is above its cap, the catcher stops and says so.
- **A purchase is never reported as "no order".** The purchase message is sent before the result is stored, and before stopping on any error the catcher looks for its own server once more.
- **Out of stock is not an error.** `412 resource_unavailable` and `422 placement_error` move on to the next type and location in the same poll.
- **One way to fail.** Network errors, `5xx`, `429`, `conflict` and `locked` are retried at the next poll. Any other refusal stops the catcher with one message. There are no fallbacks and no silent retries of an order.
- **Secrets stay secret.** The API token and the secrets of your notification channel never reach a log line, a message, the stored state or the status page; an unexpected error is reported by its class name only.
- **Nothing happens without you.** After a deploy the catcher is idle. It polls only after you pressed Arm on the status page, and a request without a valid session never reaches the catcher.

What it cannot guarantee: that Hetzner has stock, and that the order arrives first. It can only be quick.

## How it runs

One Worker serves the status page. One [Durable Object](https://developers.cloudflare.com/durable-objects/) keeps the state and is its own scheduler: an alarm runs one poll and sets the next alarm. A cron trigger every five minutes only restarts an alarm that got lost.

A poll without stock costs two Hetzner requests: the lookup of the server name and the list of server types. Hetzner allows 3600 requests per hour and project; the catcher uses at most half of that: after every poll it waits the configured interval or two seconds per request it made, whichever is longer.

Free plan of Cloudflare Workers, as documented on 2026-12-01: 100,000 Durable Object requests and 100,000 stored rows per day, 10 ms of CPU and 50 outgoing requests per invocation. A poll every 15 seconds needs 5,760 alarms and about 11,500 row writes per day. Because of the limit of 50 outgoing requests, the create action of the new server and the rehearsal are followed over several alarms instead of in one long loop.

## Settings

Every setting is a secret or variable of the Worker. `npm run setup` asks for them and writes `.env`; [.env.example](../.env.example) lists them with a link each, for filling in by hand. `npx wrangler secret bulk .env` uploads the file. An unknown `HETZNER_CATCHER_*` name, a missing required setting or a malformed value is listed on the status page and blocks every action. Nothing that decides what is bought has a default.

| Name                             | Required | Meaning                                                                                                            |
| -------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| `HETZNER_CATCHER_HCLOUD_TOKEN`   | yes      | Hetzner Cloud API token of the project, read and write                                                             |
| `HETZNER_CATCHER_NOTIFY`         | yes      | How you are told: `telegram`, `ntfy`, `email` or `none`. See [Notifications](#notifications)                       |
| `HETZNER_CATCHER_ADMIN_KEY`      | yes      | Your password for the status page, at least 24 characters without spaces                                           |
| `HETZNER_CATCHER_NAME`           | yes      | Name of the server to buy, a lowercase hostname                                                                    |
| `HETZNER_CATCHER_TYPES`          | yes      | Wanted types in order of preference, each with its cap: `cx43=16.00,cax31=21.00`. The cap is net per month         |
| `HETZNER_CATCHER_CURRENCY`       | yes      | Currency of the caps, `EUR` or `USD`. It must be the currency of your Hetzner account                              |
| `HETZNER_CATCHER_LOCATIONS`      | yes      | Wanted locations in order of preference: `nbg1,fsn1,hel1`                                                          |
| `HETZNER_CATCHER_IMAGE`          | yes      | Name of a system image: `ubuntu-24.04`                                                                             |
| `HETZNER_CATCHER_SSH_KEYS`       | yes      | Names of SSH keys in the project, separated by commas, at most 6                                                   |
| `HETZNER_CATCHER_PROJECT_MARKER` | no       | Name of a server that already exists in the project. Proves that the token belongs to the project you have in mind |
| `HETZNER_CATCHER_INTERVAL`       | no       | Seconds between polls, 4 to 3600. Default 15                                                                       |
| `HETZNER_CATCHER_USER_DATA`      | no       | Cloud-init user data for the new server, at most 5 KB. Set it from a file, see below                               |

The order contains the name, the type, the location, the image, the SSH keys, the user data and the label `managed-by=hetzner-catcher`; the server is started after creation and gets a Primary IPv4, which Hetzner bills on top of the price. Types are tried in the order given, each in every location in the order given.

Change one setting later with `npx wrangler secret put HETZNER_CATCHER_NAME`, or in the Cloudflare dashboard. User data has line breaks and often a `$`, which a `.env` file does not carry unchanged: set it with `npx wrangler secret put HETZNER_CATCHER_USER_DATA < cloud-init.yml`.

The `.env` file holds every secret in plain text. Delete it once the settings are uploaded.

## Notifications

Exactly one channel is used. There is no fallback from one to another: when the chosen channel does not deliver the "armed" message, the catcher stops before the first poll. Only the settings of the chosen channel are read.

| Channel    | Settings                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `telegram` | `HETZNER_CATCHER_TELEGRAM_BOT_TOKEN`, `HETZNER_CATCHER_TELEGRAM_CHAT_ID` (a number, or `@channelname`)                          |
| `ntfy`     | `HETZNER_CATCHER_NTFY_URL` (the https address of one topic), optional `HETZNER_CATCHER_NTFY_TOKEN`                              |
| `email`    | `HETZNER_CATCHER_EMAIL_API_TOKEN`, `HETZNER_CATCHER_EMAIL_ACCOUNT_ID`, `HETZNER_CATCHER_EMAIL_FROM`, `HETZNER_CATCHER_EMAIL_TO` |
| `none`     | none                                                                                                                            |

- **Telegram.** Create a bot with [@BotFather](https://t.me/BotFather) and send it a message first, or it may not write to you.
- **ntfy.** Install the app, subscribe to a topic with a long random name and give its address, for example `https://ntfy.sh/a-long-random-name`. The name is the only protection: whoever knows it reads your messages, which hold the addresses of the new server. A public ntfy server limits anonymous senders by their network address, and Workers share theirs with others; with an ntfy account, set the access token.
- **E-mail.** It is sent by [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/), which is in beta. Your domain must use Cloudflare DNS and be onboarded in the dashboard under Email Service; the sender is an address on that domain. On the Workers Free plan Cloudflare delivers only to verified destination addresses of your account. The API token needs the permission "Email Sending: Edit". The first line of a message is the subject.
- **None.** Nothing is sent. The status page is the only place where you see a purchase or a stop, so look at it.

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
- The sign-in is one shared admin key, kept in a signed cookie for 12 hours.
- Cloudflare delivers alarms at least once and may delay them. Expect the configured interval as a minimum, not as a promise.
- One invocation may make 50 outgoing requests. The settings therefore allow at most 24 combinations of type and location, and at most 6 SSH keys.

## Try it without any account

```bash
npm install
npm run demo
```

This runs the same Worker on your machine against a fake Hetzner. Open <http://localhost:8787>, sign in with the admin key from [demo/wrangler.jsonc](../demo/wrangler.jsonc) and press Arm: stock appears after a few polls, and nothing leaves your machine.

## Development

```bash
npm install     # dependencies and generated types
npm run check   # lint, type check, tests with coverage, build
```

The logic in [src/catcher.ts](../src/catcher.ts) takes its HTTP transport as an argument. The tests run it, the Durable Object and the Worker inside the Workers runtime against the fake in [test/fake-cloud.ts](../test/fake-cloud.ts). The deployed Worker has no dependencies; development has six, all in `package.json`. See [AGENTS.md](../AGENTS.md) for the layout and [specs](specs) for the design.
