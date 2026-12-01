# Contributing

Thank you for helping. This tool spends its users' money, so a few rules are strict.

## Before you start

- A bug or an idea: open an [issue](https://github.com/3amyatin/hetzner-catcher/issues) first, so that nobody builds what will not be merged.
- A security problem: report it privately, as [SECURITY.md](SECURITY.md) says. Never in a public issue.
- Never paste a token, an admin key or the address of an ntfy topic anywhere. Also not a revoked one.

## Working on it

```bash
npm install     # dependencies and generated types
npm run demo    # the Worker on your machine, against a fake Hetzner
npm run check   # lint, type check, tests with coverage, build
```

[AGENTS.md](AGENTS.md) describes the layout.

## Rules

- No test, script or demo calls the real Hetzner API or a real notification service.
- One path, fail fast: no fallback values, no second way to do the same thing, no retry of an order.
- A change of behaviour comes with a test. `npm run check` passes, and line coverage of `src/` stays at 90% or more.
- No new dependency without an issue that agrees on it: the deployed Worker has none.
- Commit messages are `<scope>: <description>`, for example `wizard: ask for the image`.
