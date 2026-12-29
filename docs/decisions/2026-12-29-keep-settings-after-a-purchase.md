# Keep the settings after a purchase; delete only the Hetzner token

Date: 2026-12-29. Decided by: the owner ("prefill my default parameters, save them in settings, recall them for new servers"), spec approved on 2026-12-29. Supersedes item 2 of the decisions in the [spec of 2026-12-02](../specs/2026-12-02-web-setup.md), which deleted every setting once a purchase was settled. Source: [spec of 2026-12-29](../specs/2026-12-29-friendlier-pages.md).

**Context.** Who buys one server often buys the next one with the same types, limits, locations, image, keys and channel, and had to enter all of it again.

**Decision.** When a purchase is settled, only the Hetzner token is deleted. Everything else stays and fills the form of the next search; the server name is proposed one higher (`web-2` becomes `web-3`, `target` becomes `target-2`). Every search is kept in a table `runs` and shown on the page History.

**Reason.** The token was the reason for the deletion: it can create and delete everything in the project and has no use after the purchase. The other settings are not dangerous to keep; the notification secrets only send messages.

**Rejected.** Keeping the token too (it would lie in storage with no use). A separate "defaults" record beside the settings (two records for one thing, against [one path](2026-12-01-one-path-no-retry.md)).

**Reopen when** the notification secrets should leave storage as well; then they move with the token.
