# Keep the settings in the Durable Object; the admin key is the one Worker secret

Date: 2026-12-02. Decided by: the owner, taking the recommendations of an agent (Claude Code). Source: [spec of 2026-12-02](../specs/2026-12-02-web-setup.md).

**Context.** The owner should set up the catcher in the browser, picking types, prices, locations and SSH keys from lists read from the Hetzner project, without a terminal wizard and without a `.env` file with every secret on their machine.

**Decision.** All settings, the Hetzner token and the notification secrets included, are one record `settings` in the Durable Object; `loadConfig` is its only validator. The Worker's environment holds the admin key and nothing else. The setup pages are the one way to write the record: the terminal wizard was removed. No setup route works while the catcher runs.

**Reason.** Lists instead of typed fields, checked before anything runs. The admin key stays a Worker secret so that the sign-in is checked without touching the object and the Deploy button can ask for it. While the catcher runs, the alarm reads the record at every step, so an edit would change caps under a running search.

**Cost.** A member of the Cloudflare account can read the token in the dashboard; the admin key decides what is bought.

**Rejected.** The Deploy button alone with typed secrets (no lists, no prices, no check). A one-time setup code (could only be shown in a log line). The first visitor claims the Worker (a write path without a session on a guessable address). Keeping the wizard beside the pages (a second interface to the same thing). Encrypting the record with a key derived from the admin key (whoever reads the storage can deploy code that reads the key).

**Reopen when** Cloudflare offers per-object secrets that the dashboard does not show.
