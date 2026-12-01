# Project instructions

A Cloudflare Worker in TypeScript that orders one Hetzner Cloud server when a wanted type is in stock. Read [README.md](README.md) for what it does and [docs/specs](docs/specs) for the design.

## Layout

- `src/catcher.ts`: all the logic. It takes its HTTP transport, sleep and log as arguments and knows nothing about Cloudflare.
- `src/object.ts`: the Durable Object. It keeps the state and schedules itself with alarms.
- `src/index.ts`: the Worker. Sign-in, routes, the cron trigger.
- `src/page.ts`: the server-rendered pages.
- `src/runtime.ts`: fetch, sleep and clock, replaceable by the tests and the demo.
- `src/wizard.ts`: the setup questions. It takes its terminal and HTTP transport as arguments, only reads, and is not part of the Worker.
- `scripts/setup.mjs`: `npm run setup`. The real terminal around the wizard; it writes `.env`.
- `test/`: the fake Hetzner Cloud and notification services, and the tests. They run inside the Workers runtime.
- `demo/`: the same Worker against the fake, for `npm run demo`.

## Rules

- Never call the real Hetzner API or a real notification service from a test, a script or the demo, and never deploy from an automated session without the owner's explicit go-ahead: an order costs money.
- One path, fail fast: no fallback values, no second way to do the same thing, no retry of an order.
- A change of behaviour comes with a test. `npm run check` must pass; line coverage of `src/` stays at 90% or more.
- No secret and no value of a real deployment in the repository, in a test or in an example.
- Only the class name of an unexpected error may reach a log line, a message, the state or a page.
- Node.js runs `src/wizard.ts` as it is, without a build: `src/` uses only TypeScript syntax that can be erased, and the wizard imports with the `.ts` extension.
- Commits carry the owner's GitHub noreply address, never another one. In a new clone, before the first commit, set `author.name`, `author.email`, `committer.name` and `committer.email` in the clone's own Git config to `3amyatin` and `10171333+3amyatin@users.noreply.github.com`.
- Integrate a reviewed pull request by fast-forwarding `main` to its branch and pushing. GitHub's merge button writes the address of the account into the commit; a fast-forward keeps the commits as they are and GitHub marks the pull request as merged.
- Node.js and npm are the only tools; everything runs through the scripts in `package.json`. Do not add dependencies: the deployed Worker has none, and development has six.

## Commands

- `npm install`: dependencies and generated types.
- `npm run check`: lint, type check, tests with coverage, build.
- `npm test`, `npm run lint`, `npm run format`, `npm run build`.
- `npm run setup`: the wizard. It reads from the real Hetzner project whose token it is given: do not run it from an automated session.
- `npm run demo`: local Worker against the fake API.
- `npm run deploy`: deploy to the Cloudflare account you are logged in to.
