# hetzner-catcher

[![CI](https://github.com/3amyatin/hetzner-catcher/actions/workflows/ci.yml/badge.svg)](https://github.com/3amyatin/hetzner-catcher/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Get the Hetzner Cloud server that is always sold out.**

The good Hetzner Cloud server types sell out and come back for a few minutes at a time. hetzner-catcher watches the stock for you day and night and orders your server the moment it can: once, and never above your price limit. Then it tells you and stops.

- **Free.** It runs on the free plan of Cloudflare Workers. No server of your own, nothing to keep running.
- **Quick.** It looks every 15 seconds, also at 4 a.m.
- **Careful.** One server, not two. Never above your limit. Nothing happens before you press Start watching.
- **Plain.** Pages in English, German and Russian, a step-by-step setup, the servers you have and every server type with its price to pick from, and a history that keeps bought servers apart from searches.

It does not: buy more than one server per search, retry an order, watch another cloud than Hetzner Cloud, or promise that Hetzner has stock.

<p>
  <img src="docs/images/armed.jpg" width="49%" alt="Watching: the stock of every wanted type per location, checked every few seconds">
  <img src="docs/images/bought.jpg" width="49%" alt="Bought: the new server with its type, location, price and addresses">
</p>

> [!WARNING]
> **This tool spends real money.** Once it watches, it orders without asking again. It needs a Hetzner API token that can create and delete everything in one project: use a project you can afford to lose, set tight price limits, and revoke the token once the server is bought. No warranty.

## Start in ten minutes

You need [Node.js](https://nodejs.org) 22.12 or newer, a free [Cloudflare](https://dash.cloudflare.com/sign-up) account and a Hetzner Cloud project with your SSH key and a read-and-write API token.

```bash
git clone https://github.com/3amyatin/hetzner-catcher.git
cd hetzner-catcher
npm install
npx wrangler deploy
npx wrangler secret put HETZNER_CATCHER_ADMIN_KEY
```

The last command asks for the admin key: your password for the pages, 24 or more random characters without spaces. `node -p "crypto.randomBytes(24).toString('hex')"` prints one.

No terminal? [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/3amyatin/hetzner-catcher) copies this repository into your GitHub account, asks for the admin key and deploys it from there.

Open the address that `wrangler deploy` or the Cloudflare dashboard shows, sign in with that password, and:

1. Press **Set up**. Eight short steps lead you through it, with links and a recommended choice on each: paste the Hetzner API token, then pick the server types with your price limits, your favourite locations in order, the image, your SSH keys and how you want to be told. The lists and prices come from your Hetzner project, so you pick instead of typing. **Servers** shows every type in every location with its price; **Add to catch list** puts one on your list. It orders nothing.
2. Press **Test**. It checks your settings and sends a test message. It costs nothing.
3. Tick the box, press **Start watching** and close the tab.
4. Wait for the message with the address of your new server. The Hetzner token is then deleted; your other settings stay for the next search, which needs only a new token.
5. Clean up when you are done: `npx wrangler delete`, and revoke the API token.

## Your own address, sign-in and monitoring

All optional; without them the Worker answers on its `workers.dev` address and the admin key is the password.

- **Your own domain.** Add a [Workers custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) for a zone in your Cloudflare account: in the dashboard under Workers & Pages → hetzner-catcher → Settings → Domains & Routes → Add → Custom domain, or with `npx wrangler deploy --domain catcher.example.com`. It is not written into `wrangler.jsonc`, so your domain stays out of the repository. Once the domain answers, turn the `workers.dev` address off in the same place.
- **Sign-in through your identity provider (OpenID Connect).** Register a confidential client with the redirect URI `https://<your address>/login/callback` and the scopes `openid email`, then set four Worker secrets with `npx wrangler secret put`: `HETZNER_CATCHER_OIDC_ISSUER` (the issuer URL, exactly as the provider's discovery document writes it), `HETZNER_CATCHER_OIDC_CLIENT_ID`, `HETZNER_CATCHER_OIDC_CLIENT_SECRET` and `HETZNER_CATCHER_OIDC_ALLOWED`: the one subject (`sub`) admitted, or one verified e-mail address. The page then sends you to the provider instead of asking for the admin key. The admin key stays set: it signs the session, and a script can still sign in with it at `POST /login`.
- **Cloudflare Access.** Put a self-hosted [Access application](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/) in front of your domain and set `HETZNER_CATCHER_ACCESS_TEAM_DOMAIN` (like `yourteam.cloudflareaccess.com`) and `HETZNER_CATCHER_ACCESS_AUDIENCE` (the application's audience tag). The Worker then checks the signed `Cf-Access-Jwt-Assertion` of every request and refuses one without a valid token; the admin key sign-in is gone. Set the secrets of one provider only, OpenID Connect or Access.
- **Health.** `GET /healthz` answers `200 ok` when the Durable Object answers, without a sign-in, for an outside check. With Access, give `/healthz` a bypass policy.
- **Heartbeat.** Set `HETZNER_CATCHER_HEARTBEAT_URL` to the ping URL, without a query, of a check at [healthchecks.io](https://healthchecks.io) or a compatible service, with a period of 5 minutes. The cron trigger requests it every five minutes after it made sure the alarm runs, and the URL with `/fail` when that failed.

## How it tells you

You choose one in the setup:

| Channel  | You get                       | You need                                         |
| -------- | ----------------------------- | ------------------------------------------------ |
| Telegram | a message from your own bot   | a bot from [@BotFather](https://t.me/BotFather)  |
| ntfy     | a push message on your phone  | the [ntfy](https://ntfy.sh) app and a topic name |
| Pushover | a push message on your phone  | the [Pushover](https://pushover.net) app         |
| E-mail   | an e-mail, sent by Cloudflare | a domain on Cloudflare                           |
| None     | nothing: you look at the page | nothing                                          |

## More

- [How it works](docs/how-it-works.md): the guarantees in detail, every setting, the paid test order, limits, and a demo that needs no account.
- [Architecture](docs/architecture.md) and [decisions](docs/decisions/): how it is built and why.
- [Contributing](CONTRIBUTING.md).
- [Security](SECURITY.md): what you trust when you run it, and how to report a problem.

[MIT](LICENSE). Not affiliated with Hetzner Online GmbH or Cloudflare, Inc.
