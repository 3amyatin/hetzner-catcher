import {
  ACTION_STEP,
  advanceRehearsal,
  type Bought,
  type Config,
  type Deps,
  followAction,
  Hetzner,
  type Job,
  Notifier,
  newRehearsal,
  type Outcome,
  type Report,
  type Result,
  step,
} from "../src/catcher";
import type { FakeCloud } from "./fake-cloud";

export { ADMIN_KEY, SETTINGS } from "./settings";

export const CONFIG: Config = {
  token: "hetzner-secret",
  notify: { channel: "telegram", botToken: "bot-secret", chatId: "42" },
  name: "target",
  types: [
    { name: "cx43", cap: "16.00" },
    { name: "cax31", cap: "21.00" },
  ],
  currency: "EUR",
  locations: ["nbg1", "fsn1", "hel1"],
  image: "ubuntu-24.04",
  sshKeys: ["deploy-key"],
  projectMarker: "marker",
  interval: 15,
  dailyReport: true,
  reportTime: "08:00",
  timeZone: "UTC",
  overCapRemind: 1,
  serverDetails: true,
  userData: "#cloud-config\n",
};

export interface Harness {
  cloud: FakeCloud;
  config: Config;
  deps: Deps;
  /** Seconds the catcher asked to sleep or wait, in order. */
  sleeps: number[];
  logs: string[];
  /** Every purchase record the catcher asked to persist. */
  records: Result[];
}

export function harness(cloud: FakeCloud, config: Config = CONFIG): Harness {
  const sleeps: number[] = [];
  const logs: string[] = [];
  const sleep = async (seconds: number): Promise<void> => {
    sleeps.push(seconds);
  };
  const log = (line: string): void => {
    logs.push(line);
  };
  return {
    cloud,
    config,
    sleeps,
    logs,
    records: [],
    deps: {
      api: new Hetzner(config.token, cloud.transport),
      notifier: new Notifier(config.notify, cloud.transport, sleep, log),
      sleep,
      log,
    },
  };
}

export type End =
  | { status: "polling"; outcomes: Outcome[] }
  | { status: "stopped"; reason: string; outcomes: Outcome[] }
  | { status: "bought"; result: Result; outcomes: Outcome[] };

/**
 * Poll the way the Durable Object does, without it: until a result, or `polls` polls passed.
 * `between` runs after every poll that ended without a result.
 */
export async function run(
  h: Harness,
  options: {
    polls?: number;
    verified?: boolean;
    between?: () => void;
    record?: (result: Result) => void;
    live?: () => boolean;
  } = {},
): Promise<End> {
  let verified = options.verified ?? false;
  const outcomes: Outcome[] = [];
  const record = async (result: Result): Promise<void> => {
    options.record?.(result);
    h.records.push(result);
  };
  for (let poll = 0; poll < (options.polls ?? 20); poll += 1) {
    const outcome = await step(h.deps, h.config, {
      get verified() {
        return verified;
      },
      markVerified: async () => {
        verified = true;
      },
      record,
      live: options.live ?? (() => true),
    });
    outcomes.push(outcome);
    if (outcome.kind === "stopped") return { status: "stopped", reason: outcome.reason, outcomes };
    if (outcome.kind === "bought") {
      let bought: Bought = outcome;
      while (bought.follow) {
        h.sleeps.push(ACTION_STEP);
        bought = await followAction(h.deps, h.config, bought.result, bought.follow, record);
      }
      return { status: "bought", result: bought.result, outcomes };
    }
    h.sleeps.push(h.config.interval);
    options.between?.();
  }
  return { status: "polling", outcomes };
}

/** Run a rehearsal to its report, stage by stage, as the alarms would. */
export async function rehearse(h: Harness, start: Job = newRehearsal()): Promise<Report> {
  let job = start;
  for (let stage = 0; stage < 200; stage += 1) {
    const next = await advanceRehearsal(h.deps, h.config, job);
    if ("report" in next) return next.report;
    if (next.wait) h.sleeps.push(next.wait);
    job = next.job;
  }
  throw new Error("the rehearsal did not end");
}

/** Everything a test can look at for a leaked secret. */
export function everything(h: Harness, extra: unknown = ""): string {
  return [h.logs.join("\n"), h.cloud.messages.join("\n"), JSON.stringify(h.records), JSON.stringify(extra)].join("\n");
}
