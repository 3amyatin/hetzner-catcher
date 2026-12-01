import { DurableObject } from "cloudflare:workers";
import {
  ACTION_STEP,
  advanceRehearsal,
  type Config,
  DEFAULT_INTERVAL,
  type Deps,
  errorName,
  type Follow,
  fingerprint,
  followAction,
  Hetzner,
  httpSend,
  type Job,
  loadConfig,
  Notifier,
  newRehearsal,
  type Offer,
  pictureText,
  preflight,
  REHEARSAL_NAME,
  type Recorder,
  type Result,
  SECONDS_PER_REQUEST,
  step,
} from "./catcher";
import { runtime } from "./runtime";

export type Phase = "idle" | "armed" | "bought" | "stopped";

export interface State {
  phase: Phase;
  /** Counts the times the catcher was armed, so a poll that outlives a Disarm changes nothing. */
  run: number;
  polls: number;
  reason?: string;
  result?: Result;
  /** The create action of the purchase while it is still running. */
  follow?: Follow;
  /** Fingerprint of the configuration whose start checks passed. */
  verified?: string;
  job?: Job;
  armedAt?: number;
  lastPollAt?: number;
  lastError?: string;
  picture?: Offer[];
  pictureLogged?: string;
  pictureLoggedAt?: number;
  report?: { title: string; at: number; passed: boolean; lines: string[] };
}

export interface LogEntry {
  at: number;
  line: string;
}

export interface View {
  state: State;
  events: LogEntry[];
  alarmAt: number | null;
  now: number;
}

export interface Answer {
  ok: boolean;
  message: string;
}

const EVENTS_KEPT = 200;
const EVENTS_SHOWN = 60;
const PICTURE_EVERY = 3_600_000;
const INVALID = "the configuration has errors; the status page lists them";

function refuse(message: string): Answer {
  return { ok: false, message };
}

/**
 * The one catcher of a deployment. It keeps the state, and it is its own scheduler: every
 * alarm does one small piece of work and sets the next alarm.
 */
export class Catcher extends DurableObject<Env> {
  #alarmRunning = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, line TEXT NOT NULL)",
    );
  }

  #state(): State {
    return this.ctx.storage.kv.get<State>("state") ?? { phase: "idle", run: 0, polls: 0 };
  }

  #change(change: (state: State) => void): State {
    const state = this.#state();
    change(state);
    this.ctx.storage.kv.put("state", state);
    return state;
  }

  #log = (line: string): void => {
    console.log(line);
    const { id } = this.ctx.storage.sql
      .exec<{ id: number }>("INSERT INTO events (at, line) VALUES (?, ?) RETURNING id", runtime.now(), line)
      .one();
    this.ctx.storage.sql.exec("DELETE FROM events WHERE id <= ?", id - EVENTS_KEPT);
  };

  #config(): Config | undefined {
    const loaded = loadConfig(this.env as unknown as Record<string, unknown>);
    return "config" in loaded ? loaded.config : undefined;
  }

  #deps(config: Config): Deps {
    const transport = httpSend(runtime.fetch);
    return {
      api: new Hetzner(config.token, transport),
      notifier: new Notifier(config.notify, transport, runtime.sleep, this.#log),
      sleep: runtime.sleep,
      log: this.#log,
    };
  }

  // -------------------------------------------------------------------------------------------
  // What the operator can ask for

  async view(): Promise<View> {
    const events = this.ctx.storage.sql
      .exec<{ at: number; line: string }>("SELECT at, line FROM events ORDER BY id DESC LIMIT ?", EVENTS_SHOWN)
      .toArray();
    const state = this.#state();
    // A digest of the settings, secrets included: nobody outside needs it.
    delete state.verified;
    return { state, events, alarmAt: await this.ctx.storage.getAlarm(), now: runtime.now() };
  }

  async preflight(): Promise<Answer> {
    const config = this.#config();
    if (!config) return refuse(INVALID);
    if (this.#state().job) return refuse("the rehearsal is still running");
    const report = await preflight(this.#deps(config), config);
    this.#change((state) => {
      state.report = { title: "Preflight", at: runtime.now(), ...report };
    });
    return { ok: report.passed, message: report.passed ? "Preflight passed." : "Preflight failed; see the report." };
  }

  async arm(): Promise<Answer> {
    const state = this.#state();
    if (state.job) return refuse("the rehearsal is still running");
    if (state.phase !== "idle" && state.phase !== "stopped") return refuse(`the catcher is already ${state.phase}`);
    if (!this.#config()) return refuse(INVALID);
    this.#change((next) => {
      next.phase = "armed";
      next.run += 1;
      next.polls = 0;
      next.armedAt = runtime.now();
      next.reason = next.verified = next.lastPollAt = next.lastError = undefined;
      next.picture = next.pictureLogged = next.pictureLoggedAt = undefined;
    });
    this.#log("arm requested");
    await this.ctx.storage.setAlarm(runtime.now());
    return { ok: true, message: "Armed. The start checks run now, before the first poll." };
  }

  async disarm(): Promise<Answer> {
    if (this.#state().phase !== "armed") return refuse("the catcher is not armed");
    this.#change((state) => {
      state.phase = "idle";
    });
    await this.ctx.storage.deleteAlarm();
    this.#log("disarmed");
    return { ok: true, message: "Disarmed. Nothing is ordered until you arm it again." };
  }

  /** Forget a result, bought or stopped. An Arm afterwards finds a server that still exists. */
  async reset(): Promise<Answer> {
    const state = this.#state();
    if (state.phase !== "bought" && state.phase !== "stopped") return refuse("there is no result to forget");
    if (state.follow) return refuse("the create action is still being followed");
    this.#change((next) => {
      next.phase = "idle";
      next.result = next.reason = next.verified = undefined;
    });
    this.#log("result forgotten");
    return { ok: true, message: "Back to idle." };
  }

  async rehearse(): Promise<Answer> {
    const state = this.#state();
    if (state.job) return refuse("the rehearsal is already running");
    if (state.phase === "armed" || state.follow) return refuse("disarm the catcher before a rehearsal");
    if (!this.#config()) return refuse(INVALID);
    this.#change((next) => {
      next.job = newRehearsal();
    });
    this.#log("rehearsal requested");
    await this.ctx.storage.setAlarm(runtime.now());
    return { ok: true, message: "Rehearsal started: one paid order, deleted right away. The report follows." };
  }

  /** Called by the cron trigger. An alarm that got lost is the only way the catcher could stall. */
  async watchdog(): Promise<void> {
    if (this.#alarmRunning || !this.#due(this.#state())) return;
    if ((await this.ctx.storage.getAlarm()) !== null) return;
    this.#log("the alarm was missing; restarted");
    await this.ctx.storage.setAlarm(runtime.now());
  }

  // -------------------------------------------------------------------------------------------
  // The alarm

  #due(state: State): boolean {
    return state.phase === "armed" || Boolean(state.job) || Boolean(state.follow);
  }

  override async alarm(): Promise<void> {
    this.#alarmRunning = true;
    let wait: number | undefined;
    try {
      wait = await this.#tick();
    } catch (error) {
      // Nothing below may end the chain of alarms: only the class name, then carry on.
      this.#log(`alarm failed: unexpected ${errorName(error)}`);
      wait = this.#due(this.#state()) ? DEFAULT_INTERVAL : undefined;
    } finally {
      this.#alarmRunning = false;
    }
    if (wait !== undefined) await this.ctx.storage.setAlarm(runtime.now() + wait * 1000);
  }

  /** One piece of work. Returns the seconds until the next one, or undefined when none is due. */
  async #tick(): Promise<number | undefined> {
    const state = this.#state();
    if (!this.#due(state)) return undefined;
    const config = this.#config();
    if (!config) {
      this.#change((next) => {
        if (next.phase === "armed") {
          next.phase = "stopped";
          next.reason = INVALID;
        }
        if (next.job) {
          const lines = [
            `FAIL ${INVALID}`,
            `     look for a server named ${REHEARSAL_NAME} in the project and delete it`,
          ];
          next.report = { title: "Rehearsal", at: runtime.now(), passed: false, lines };
        }
        if (next.follow && next.result) next.result.action = "unknown: the settings became invalid while it ran";
        next.job = next.follow = undefined;
      });
      this.#log(`stopped: ${INVALID}`);
      return undefined;
    }
    const deps = this.#deps(config);
    if (state.job) return this.#rehearse(deps, config, state.job);
    if (state.follow && state.result) return this.#follow(deps, config, state.result, state.follow);
    return this.#poll(deps, config, state.run);
  }

  async #poll(deps: Deps, config: Config, run: number): Promise<number | undefined> {
    const mark = await fingerprint(config);
    const record: Recorder = async (result) => {
      this.#change((state) => {
        state.phase = "bought";
        state.result = result;
      });
    };
    const outcome = await step(deps, config, {
      verified: this.#state().verified === mark,
      markVerified: async () => {
        this.#change((state) => {
          if (state.run === run) state.verified = mark;
        });
      },
      record,
      live: () => {
        const state = this.#state();
        return state.phase === "armed" && state.run === run;
      },
    });
    const now = runtime.now();
    let wait: number | undefined;
    this.#change((state) => {
      if (outcome.kind === "bought") {
        // A purchase counts whatever the operator did meanwhile.
        state.phase = "bought";
        state.result = outcome.result;
        state.follow = outcome.follow;
        wait = outcome.follow ? ACTION_STEP : undefined;
        return;
      }
      if (state.phase !== "armed" || state.run !== run) return;
      state.polls += 1;
      state.lastPollAt = now;
      if (outcome.kind === "stopped") {
        state.phase = "stopped";
        state.reason = outcome.reason;
        return;
      }
      state.lastError = outcome.kind === "retry" ? outcome.error : undefined;
      if (outcome.kind === "waiting") {
        state.picture = outcome.picture;
        const text = pictureText(outcome.picture);
        if (text !== state.pictureLogged || now - (state.pictureLoggedAt ?? 0) >= PICTURE_EVERY) {
          this.#log(`poll ${state.polls}: ${text}`);
          state.pictureLogged = text;
          state.pictureLoggedAt = now;
        }
      }
      // Never more than half of what Hetzner allows, however short the interval.
      wait = Math.max(config.interval, SECONDS_PER_REQUEST * deps.api.requests);
    });
    return wait;
  }

  async #follow(deps: Deps, config: Config, result: Result, follow: Follow): Promise<number | undefined> {
    const record: Recorder = async (settled) => {
      this.#change((state) => {
        state.result = settled;
      });
    };
    const next = await followAction(deps, config, result, follow, record);
    this.#change((state) => {
      state.result = next.result;
      state.follow = next.follow;
    });
    return next.follow ? ACTION_STEP : undefined;
  }

  async #rehearse(deps: Deps, config: Config, job: Job): Promise<number | undefined> {
    const next = await advanceRehearsal(deps, config, job);
    this.#change((state) => {
      if ("report" in next) {
        state.job = undefined;
        state.report = { title: "Rehearsal", at: runtime.now(), ...next.report };
      } else {
        state.job = next.job;
      }
    });
    return "report" in next ? undefined : next.wait;
  }
}
