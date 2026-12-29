# Project instructions

A Cloudflare Worker in TypeScript that orders one Hetzner Cloud server when a wanted type is in stock. Read [README.md](README.md) for what it does, [docs/architecture.md](docs/architecture.md) for how it is built, [docs/decisions](docs/decisions) for why, and [docs/specs](docs/specs) for the designs.

## Rules

- Never call the real Hetzner API or a real notification service from a test, a script or the demo, and never deploy from an automated session without the owner's explicit go-ahead: an order costs money.
- One path, fail fast: no fallback values, no second way to do the same thing, no retry of an order ([why](docs/decisions/2026-12-01-one-path-no-retry.md)).
- A change of behaviour comes with a test. `npm run check` must pass; line coverage of `src/` stays at 90% or more.
- No secret and no value of a real deployment in the repository, in a test or in an example.
- Only the class name of an unexpected error may reach a log line, a message, the state or a page.
- Every text of a page goes through `t()` in `src/i18n.ts` with a German and a Russian translation; the words of the catcher itself (events, reasons, reports, messages) stay English. A placeholder like `{name}` must appear in all three.
- The settings are one record, `settings`, in the Durable Object, and `loadConfig` is their only validator; `loadNotify`, for the notification step alone, runs the same checks of the same code on the channel settings. The Worker's environment holds the admin key and the optional sign-in and heartbeat settings that `src/auth.ts` reads ([why](docs/decisions/2026-12-30-sign-in-through-a-provider.md)), nothing else. No answer of the object carries a secret, and no setup route works while the catcher runs ([why](docs/decisions/2026-12-02-settings-in-the-durable-object.md)), except the notification step and the free test, which work while it watches but not during an order ([why](docs/decisions/2026-12-30-notifications-while-watching.md)).
- Commits carry the owner's GitHub noreply address, never another one. In a new clone, before the first commit, set `author.name`, `author.email`, `committer.name` and `committer.email` in the clone's own Git config to `3amyatin` and `10171333+3amyatin@users.noreply.github.com`.
- Integrate a reviewed pull request by fast-forwarding `main` to its branch and pushing, never with GitHub's merge button ([why](docs/decisions/2026-12-02-fast-forward-integration.md)).
- Node.js and npm are the only tools; everything runs through the scripts in `package.json`. Do not add dependencies: the deployed Worker has none, and development has six.

## Commands

- `npm install`: dependencies and generated types.
- `npm run check`: lint, type check, tests with coverage, build.
- `npm test`, `npm run lint`, `npm run format`, `npm run build`.
- `npm run demo`: local Worker against the fake API. It starts without settings; the setup accepts any token.
- `npm run deploy`: deploy to the Cloudflare account you are logged in to.
