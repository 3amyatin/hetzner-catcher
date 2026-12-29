# Run on Cloudflare Workers with one Durable Object

Date: 2026-12-01. Decided by: the owner, on the recommendation of an agent (Claude Code). Source: [spec of 2026-12-01](../specs/2026-12-01-cloudflare-worker.md), "Why Cloudflare".

**Context.** Anyone should run the catcher without a server of their own and at no cost, polling every 15 seconds day and night.

**Decision.** One Worker for the pages, one Durable Object with SQLite storage that keeps the state and schedules itself with alarms; a cron trigger only restarts a lost alarm.

**Reason.** The free plan of Workers, checked on 2026-12-01, covers a poll every 15 s (5,760 alarms and about 11,500 row writes per day against 100,000 each), and nothing pauses from inactivity.

**Rejected.** GitHub Actions (terms, 5 minute schedule), Supabase (free projects pause), Convex (hard caps), Fly.io (needs a card), Google Apps Script (90 minutes of triggers per day), Deno Deploy and Val Town (announced shutdown). An earlier Python and systemd design needed a server of one's own.

**Reopen when** the free plan loses Durable Objects or alarms, or its limits drop below one poll per 15 seconds.
