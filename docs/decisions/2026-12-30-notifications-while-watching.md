# The notification channel may change while the catcher watches

Date: 2026-12-30. Decided by: the owner, approving the spec of an agent (Claude Code); the test-first rule by the agent, unconfirmed. Source: [spec of 2026-12-29](../specs/2026-12-29-account-servers-and-sliders.md). Supersedes, for the notification channel and the free test only, the rule "no setup route works while the catcher runs" of [2026-12-02](2026-12-02-settings-in-the-durable-object.md).

**Context.** A search can run for days. The owner wants to change where the messages go without pausing it, which would also repeat the start checks.

**Decision.** `/setup/notify` and the test (`/setup/step/7`) work while the catcher watches. The channel is saved only after a test message on the new channel arrived, and never while an alarm runs, a paid test order runs or a create action is followed. The start checks that already passed stay passed. Every other setting stays locked while the catcher runs.

**Reason.** The channel changes no cap, type, location or token, so a running search buys exactly what it would have bought. A channel that just failed its test would leave a running search silent, so it is not saved. A poll tells with the channel it read at its start, so a change during a poll could send the purchase message to the old channel while the page says the new one.

**Rejected.** Saving the channel even when the test fails (a silent search). Unlocking the whole form while watching (caps would change under a running search).

**Reopen when** the catcher can send one message on several channels at once.
