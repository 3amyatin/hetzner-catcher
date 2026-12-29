# Optional sign-in through OpenID Connect or Cloudflare Access

Date: 2026-12-30. Decided by: the owner, approving the spec of an agent (Claude Code); the details below by the agent (Claude Code, Opus 5.5), unconfirmed. Source: [spec of 2026-12-29](../specs/2026-12-29-account-servers-and-sliders.md), part B. Widens, for these settings only, the rule "the Worker's environment holds the admin key and nothing else" of [2026-12-02](2026-12-02-settings-in-the-durable-object.md).

**Context.** A self-hoster who already has an identity provider wants to sign in with it instead of typing a shared password, and to watch the catcher from outside. The repository must name no provider, domain or account of any deployment.

**Decision.**

- The sign-in, the heartbeat URL and their checks live in `src/auth.ts` and are read from Worker secrets, never from the settings record: they decide who reaches the settings, so the settings cannot hold them. One provider at a time; secrets of both, or an incomplete set, close the page with the list of what is wrong.
- OpenID Connect: authorization code flow with PKCE (S256), `state` and `nonce` in a short-lived cookie signed with the admin key, client secret sent in the body of the token request. The ID token is taken from the token endpoint over TLS in exchange for the client secret, so its claims are checked (issuer, audience, expiry, nonce) and its signature is not, as OpenID Connect Core 1.0, section 3.1.3.7 allows. One subject, or one e-mail address with `email_verified` true, is admitted.
- After the provider the Worker answers with a page that opens the status page, not with a redirect: a browser arriving from the provider's site does not send the `SameSite=Strict` session cookie along a redirect and would be sent back to the provider.
- The admin key stays required in every mode: it signs the sessions and the sign-in attempts. With OpenID Connect `POST /login` still takes it, so that a script of the deployment can change settings without a browser.
- Cloudflare Access: every request but `/healthz` must carry a `Cf-Access-Jwt-Assertion` signed with RS256 by a key of the team's certificate list, with the team as issuer, the audience tag and an expiry in the future. Its session is Access's own; there is no password sign-in.
- `/healthz` answers without a sign-in and asks the Durable Object one storage read, so an outside check sees the whole path; it says nothing about the state.
- The heartbeat is requested after the watchdog of the cron trigger, `/fail` when the watchdog failed. A failing ping is logged and never stops the watchdog.

**Reason.** No dependency: the Workers runtime has the crypto for HMAC, SHA-256 and RS256. Skipping the ID token signature removes a second network request and the key handling of every provider without weakening the flow, because the token never passes through the browser. Keeping the admin key for scripts gives one more credential, of the same strength as before the change.

**Rejected.** Verifying the ID token with the provider's JWKS (more code for no gain in this flow). Several allowed users or other providers (non-goals of the spec). The domain in `wrangler.jsonc` (it would name the deployment's domain in the repository). Refusing the admin key while OpenID Connect is set (a deployment's scripts could no longer reach the settings).

**Reopen when** the ID token can reach the Worker another way than from the token endpoint, or when more than one person should be admitted.
