# Security

## Reporting a vulnerability

Report it privately through [GitHub security advisories](https://github.com/3amyatin/hetzner-catcher/security/advisories/new). Do not open a public issue for it, and never paste a token, also not a revoked one.

Of most interest: any way to make the catcher order twice, order above a price cap, order without a valid session, delete a server that does not carry its label, or reveal a secret in a log line, a message, the stored state or a page.

Only the latest commit of the default branch is supported.

## What you trust when you run it

- **The Hetzner API token** has read and write access to a whole project. Anyone who holds it can create and delete every resource there. It is stored as a secret of your Worker and sent only to `api.hetzner.cloud`. Revoke it as soon as the server is bought.
- **The secrets of your notification channel**: the Telegram bot token is sent only to `api.telegram.org`, the ntfy access token only to the server of your topic, the Cloudflare API token for e-mail only to `api.cloudflare.com`. The address of an ntfy topic is a secret too: whoever knows it reads your messages.
- **The admin key** is the only thing between the internet and the buttons of the status page. Choose a long random one. A session is a signed expiry time in a cookie, valid for 12 hours; changing the admin key ends every session.
- **Cloudflare** runs the code and stores the secrets and the state.
- **The file `.env`** on your machine holds all of the above in plain text until you delete it. `npm run setup` creates it readable by you only, and Git ignores it.

## Design notes

- A request without a valid session never reaches the Durable Object and causes no request to Hetzner or to a notification service.
- Every button is a form post; a post whose `Origin` is not the Worker's own is refused, and the cookie is `SameSite=Strict`.
- The pages contain no script. Every value is escaped, and a content security policy allows nothing but inline styles and forms that post to the Worker itself.
- An unexpected error is reported by its class name only, because its text may carry a URL or a header.
- Dependencies are development tools only; the deployed Worker has none.
