# One path, fail fast, never retry an order

Date: 2026-12-01. Decided by: the owner. Source: [spec of 2026-12-01](../specs/2026-12-01-cloudflare-worker.md) and [AGENTS.md](../../AGENTS.md).

**Context.** An order spends real money; a second server is a loss, and a silent fallback hides why nothing was bought.

**Decision.** No fallback values, no second way to do the same thing, no retry of an order. Out of stock moves on to the next type and location; network errors, `5xx`, `429`, `conflict` and `locked` wait for the next poll; any other refusal stops the catcher with one message. Every poll first looks for a server with the target name, so a lost answer or a doubled alarm cannot order twice.

**Reason.** The guarantee "one server, not two" must hold without trusting local state.

**Rejected.** Retrying an order after an unclear answer: it may already have been placed.

**Reopen when** Hetzner offers idempotency keys for server creation.
