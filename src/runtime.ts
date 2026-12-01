import type { Fetch } from "./catcher";

/** The outside world of the Worker. The tests and the local demo replace these. */
export const runtime: { fetch: Fetch; sleep: (seconds: number) => Promise<void>; now: () => number } = {
  fetch: (url, init) => fetch(url, init),
  sleep: (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000)),
  now: () => Date.now(),
};
