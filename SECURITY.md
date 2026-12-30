# Security

## Reporting a vulnerability

Report it privately through [GitHub security advisories](https://github.com/3amyatin/hetzner-catcher/security/advisories/new). Do not open a public issue for it, and never paste a token, also not a revoked one.

Of most interest: any way to make the catcher order twice, order above a price cap, order or change a setting without a valid session, delete a server that does not carry its label, or reveal a secret in a log line, a message, the stored state of the catcher or a page.

Only the latest commit of the default branch is supported.

## What you trust when you run it

- **The Hetzner API token** has read and write access to a whole project. Anyone who holds it can create and delete every resource there. You enter it on the setup page; the Worker keeps it with the other settings in its Durable Object and sends it only to `api.hetzner.cloud`. The token is deleted once a purchase is settled (the other settings stay for the next search), but Cloudflare can restore deleted storage for 30 days: only revoking the token ends its use. Revoke it as soon as the server is bought.
- **The secrets of your notification channel**: the Telegram bot token is sent only to `api.telegram.org`, the ntfy access token only to the server of your topic, the Pushover token and user key only to `api.pushover.net`, the Cloudflare API token for e-mail only to `api.cloudflare.com`. The address of an ntfy topic is a secret too: whoever knows it reads your messages.
- **The admin key** is the only thing between the internet and the status page, and it decides what is bought: whoever holds it, or a session, can set the server types, the price limits, the name, the user data (code that runs as root on the new server) and where the messages go. It cannot read a stored secret. Choose a long random one. A session is a signed expiry time in a cookie, valid for 12 hours; changing the admin key ends every session. When settings are saved, the channel that was in force before gets one message.
- **Your identity provider**, when you set one up. With OpenID Connect the Worker admits the one subject or verified e-mail address you named, and the admin key still signs in at `POST /login`, so keep it as secret as before. The ID token comes straight from the provider's token endpoint over TLS in exchange for the client secret, so its claims (issuer, audience, expiry, nonce) are checked and its signature is not, as OpenID Connect Core allows for this flow. With Cloudflare Access the signature of every `Cf-Access-Jwt-Assertion` is checked against your team's certificates.
- **Cloudflare** runs the code and stores the settings and the state. A member of your Cloudflare account with edit access to the Worker can read the stored settings, the token included, in the dashboard.

## Design notes

- A request without a valid session never reaches the Durable Object and causes no request to Hetzner or to a notification service. The one exception is `/healthz`, which only asks the Durable Object whether it answers.
- The settings are one record in the Durable Object. No page and no answer of the object returns a secret from it; a secret field is never prefilled.
- The settings cannot change while the catcher watches, during a paid test order or while a create action is followed.
- The setup only reads from Hetzner.
- Every button is a form post; a post whose `Origin` is not the Worker's own is refused, and the cookie is `SameSite=Strict`.
- The pages contain one script, on the server list: it turns a dragged slider into a click on the step it stops on. Every value is escaped, and a content security policy allows nothing but that script, named by its SHA-256 hash, inline styles and forms that post to the Worker itself.
- An unexpected error is reported by its class name only, because its text may carry a URL or a header.
- Dependencies are development tools only; the deployed Worker has none.
