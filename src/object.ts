import { DurableObject } from "cloudflare:workers";
import {
  ACTION_STEP,
  ApiError,
  accountCurrency,
  advanceRehearsal,
  type Config,
  DEFAULT_INTERVAL,
  type Deps,
  dailyReportMessage,
  errorName,
  type Follow,
  fingerprint,
  followAction,
  goneMessage,
  Hetzner,
  httpSend,
  type Job,
  lastOccurrence,
  leftovers,
  loadConfig,
  Notifier,
  newRehearsal,
  type Offer,
  overCapMessage,
  PREFIX,
  pictureText,
  preflight,
  REHEARSAL_NAME,
  type Recorder,
  type Result,
  SECONDS_PER_REQUEST,
  type Shown,
  show,
  step,
  Transient,
} from "./catcher";
import { runtime } from "./runtime";
import { type Form, type Project, readProject, SECRETS, type Settings, telegramChat, toRecord } from "./wizard";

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
  /** The offers that were orderable at the last poll, to see what appears and what is gone. */
  inStock?: Offer[];
  /** Per `type@location`: when the owner was last told it is in stock above its cap, and that it is gone. */
  told?: Record<string, { above?: number; gone?: number }>;
  /** When the last daily report was sent; the first goes at the report time after the Arm. */
  dailyReportAt?: number;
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
  /** The settings as a page may know them: whether they exist, what is wrong, and no secret. */
  settings: { present: boolean; errors: string[]; shown?: Shown };
}

export interface Answer {
  ok: boolean;
  message: string;
}

/** What the setup pages need. `token` asks for the Hetzner token; `form` carries the lists. */
export type Setup =
  | { step: "locked" }
  | { step: "token"; notice?: Answer }
  | { step: "failed"; message: string }
  | {
      step: "form";
      project: Project;
      /** Stored settings that are no secret, without the prefix. */
      values: Record<string, string>;
      /** Names of the secret settings that are stored. */
      secrets: string[];
      /** A topic nobody can guess, proposed while none is stored. */
      topic?: string;
      /** The time zone of the browser, as Cloudflare places it, proposed while none is stored. */
      zone?: string;
      errors: string[];
    };

/** While any of this is true the alarm reads the settings, so they must not change. */
export function running(state: State): boolean {
  return state.phase === "armed" || Boolean(state.job) || Boolean(state.follow);
}

const EVENTS_KEPT = 200;
const EVENTS_SHOWN = 60;
const PICTURE_EVERY = 3_600_000;
const HOUR = 3_600_000;
const INVALID = "the configuration has errors; the status page lists them";
const LOCKED = "Disarm first: the settings cannot change while the catcher is armed or an order is being followed.";
const CHANGED = "hetzner-catcher: the settings were changed on the status page.";
const TOKEN = `${PREFIX}HCLOUD_TOKEN`;
const CURRENCY = `${PREFIX}CURRENCY`;
const TYPES = `${PREFIX}TYPES`;
const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";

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

  /** The one place the settings live. Nothing else in the storage holds a secret. */
  #record(): Settings | undefined {
    return this.ctx.storage.kv.get<Settings>("settings");
  }

  #loaded(): { config: Config } | { errors: string[]; present: boolean } {
    const left = leftovers(this.env as unknown as Record<string, unknown>);
    const record = this.#record();
    if (!record) return { errors: left, present: false };
    const loaded = loadConfig(record);
    if ("config" in loaded && left.length === 0) return loaded;
    return { errors: [...left, ...("errors" in loaded ? loaded.errors : [])], present: true };
  }

  #config(): Config | undefined {
    const loaded = this.#loaded();
    return "config" in loaded ? loaded.config : undefined;
  }

  /** Store the settings, forget what was checked against the old ones, and tell the old channel of a change. */
  async #store(next: Settings, before: Config | undefined): Promise<string> {
    const text = (record: Settings = {}): string => JSON.stringify(Object.entries(record).sort());
    const changed = text(next) !== text(this.#record());
    this.ctx.storage.kv.put("settings", next);
    this.#forgetChecks();
    this.#log(changed ? "settings saved" : "settings saved, unchanged");
    if (!changed || !before || before.notify.channel === "none") return "";
    // One attempt: it is a warning for the owner in case somebody else holds the admin key.
    const notifier = new Notifier(before.notify, httpSend(runtime.fetch), runtime.sleep, this.#log);
    const told = await notifier.send(CHANGED, 1);
    return ` The ${before.notify.channel} channel that was in force ${told ? "was told" : "could not be told"}.`;
  }

  #forgetChecks(): void {
    this.#change((state) => {
      state.verified = state.report = state.lastPollAt = undefined;
      state.picture = state.pictureLogged = state.pictureLoggedAt = undefined;
    });
  }

  /** The token has no use once the purchase is settled, so it does not stay in storage. */
  #settled(): void {
    if (this.ctx.storage.kv.delete("settings")) this.#log("settings deleted: the purchase is settled");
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
    const loaded = this.#loaded();
    const settings =
      "config" in loaded
        ? { present: true, errors: [], shown: show(loaded.config) }
        : { present: loaded.present, errors: loaded.errors };
    return { state, events, alarmAt: await this.ctx.storage.getAlarm(), now: runtime.now(), settings };
  }

  // -------------------------------------------------------------------------------------------
  // The setup. Every method refuses while the catcher runs, before any request to Hetzner.

  /** Step one: the Hetzner token. It is stored only when Hetzner accepts it. */
  async setupToken(given: string): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    const token = given.trim();
    if (!/^[\x21-\x7e]+$/.test(token)) return refuse("That is not a token: it is empty or has spaces in it.");
    let currency: string;
    try {
      currency = await accountCurrency(new Hetzner(token, httpSend(runtime.fetch)));
    } catch (error) {
      if (error instanceof ApiError) return refuse(`Hetzner refused the token: ${error.status} ${error.code}.`);
      if (error instanceof Transient) return refuse(`Hetzner could not be reached: ${error.message}. Try again.`);
      return refuse(`The token could not be checked: unexpected ${errorName(error)}.`);
    }
    // Hetzner was asked meanwhile, and the object served other requests: look again.
    if (running(this.#state())) return refuse(LOCKED);
    const next: Settings = { ...this.#record(), [TOKEN]: token };
    const old = next[CURRENCY];
    // A highest price is a number in the currency of the account it was chosen for.
    const dropped = old !== undefined && old !== currency && TYPES in next;
    if (dropped) delete next[TYPES];
    next[CURRENCY] = currency;
    const told = await this.#store(next, this.#config());
    const prices = dropped ? ` The highest prices were in ${old} and were removed: choose them again.` : "";
    return { ok: true, message: `The token works. Your account is billed in ${currency}.${prices}${told}` };
  }

  /** Step two: the lists of the project, and what is stored. */
  async setup(): Promise<Setup> {
    if (running(this.#state())) return { step: "locked" };
    const record = this.#record();
    const token = record?.[TOKEN];
    if (!record || !token) return { step: "token" };
    let project: Project;
    try {
      project = await readProject(new Hetzner(token, httpSend(runtime.fetch)));
    } catch (error) {
      if (error instanceof ApiError) {
        const message = `Hetzner refuses the stored token: ${error.status} ${error.code}. Enter a new one.`;
        return { step: "token", notice: refuse(message) };
      }
      const why = error instanceof Transient ? error.message : `unexpected ${errorName(error)}`;
      return { step: "failed", message: `The project could not be read from Hetzner: ${why}. Nothing was changed.` };
    }
    const values: Record<string, string> = {};
    const secrets: string[] = [];
    for (const [key, value] of Object.entries(record)) {
      const setting = key.slice(PREFIX.length);
      if (SECRETS.includes(setting)) secrets.push(setting);
      else values[setting] = value;
    }
    const random = crypto.getRandomValues(new Uint8Array(20));
    const topic = secrets.includes("NTFY_URL")
      ? undefined
      : `https://ntfy.sh/hetzner-catcher-${[...random].map((byte) => LETTERS[byte % LETTERS.length]).join("")}`;
    // Before the form was saved once, only the token and the currency are stored: nothing to complain about yet.
    const loaded = Object.keys(record).length > 2 ? loadConfig(record) : { errors: [] };
    return { step: "form", project, values, secrets, topic, errors: "errors" in loaded ? loaded.errors : [] };
  }

  /** Save the posted form. What is saved is what was posted: `loadConfig` judges it afterwards. */
  async saveSetup(form: Form): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    const draft = (): Settings | undefined => {
      const stored = this.#record();
      return stored?.[TOKEN] ? toRecord(form, stored) : undefined;
    };
    let next = draft();
    let chat: string | undefined;
    const bot = next?.[`${PREFIX}TELEGRAM_BOT_TOKEN`];
    if (form.find && bot) {
      chat = await telegramChat(httpSend(runtime.fetch), bot);
      // Telegram was asked meanwhile, and the object served other requests: look again.
      if (running(this.#state())) return refuse(LOCKED);
      next = draft();
      if (next && chat) next[`${PREFIX}TELEGRAM_CHAT_ID`] = chat;
    }
    if (!next) return refuse("Enter the Hetzner API token first.");
    const told = await this.#store(next, this.#config());
    if (form.find) {
      return chat
        ? { ok: true, message: `Saved. Found your chat: ${chat}.${told}` }
        : refuse(`Saved. No message to your bot was found: send it one and try again, or type the chat id.${told}`);
    }
    return "config" in loadConfig(next)
      ? { ok: true, message: `Settings saved.${told}` }
      : refuse(`Saved, but the settings are not usable yet.${told}`);
  }

  async deleteSettings(): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    if (!this.ctx.storage.kv.delete("settings")) return refuse("There are no settings to delete.");
    this.#forgetChecks();
    this.#log("settings deleted");
    return {
      ok: true,
      message: "Settings deleted, the Hetzner token included. Revoke the token if it is of no more use.",
    };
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
      next.inStock = next.told = undefined;
      next.dailyReportAt = next.armedAt;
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
    return running(state);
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
    let overCap: string | undefined;
    let gone: string | undefined;
    let daily: string | undefined;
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
        // A type that flaps in and out of stock is told at most once per reminder period, and
        // with no reminders once per Arm. Marked before it is sent: a failed delivery is not repeated.
        const key = (offer: Offer): string => `${offer.type}@${offer.location}`;
        state.told ??= {};
        const told = state.told;
        const due = (at: number | undefined): boolean =>
          at === undefined || (config.overCapRemind > 0 && now - at >= config.overCapRemind * HOUR);
        const orderable = outcome.picture.filter((offer) => offer.orderable);
        const above = orderable.filter((offer) => !offer.within);
        if (above.some((offer) => due(told[key(offer)]?.above))) {
          const reminder = above.every((offer) => told[key(offer)]?.above !== undefined);
          overCap = overCapMessage(config, outcome.picture, reminder);
          for (const offer of above) told[key(offer)] = { ...told[key(offer)], above: now };
        }
        const current = new Set(orderable.map(key));
        const vanished = (state.inStock ?? []).filter((offer) => !current.has(key(offer)));
        // Above the cap, only what the owner was told about is gone for them.
        const news = vanished.filter(
          (offer) => (offer.within || told[key(offer)]?.above !== undefined) && due(told[key(offer)]?.gone),
        );
        if (news.length) gone = goneMessage(config, news);
        for (const offer of news) told[key(offer)] = { ...told[key(offer)], gone: now };
        state.inStock = orderable;
      }
      // Marked before it is sent, so a failed delivery waits for the next day.
      const since = state.dailyReportAt ?? state.armedAt ?? now;
      if (config.dailyReport && lastOccurrence(now, config.reportTime, config.timeZone) > since) {
        state.dailyReportAt = now;
        daily = dailyReportMessage(config, { ...state, armedAt: state.armedAt ?? since, now });
      }
      // Never more than half of what Hetzner allows, however short the interval.
      wait = Math.max(config.interval, SECONDS_PER_REQUEST * deps.api.requests);
    });
    if (outcome.kind === "bought" && !outcome.follow) this.#settled();
    if (overCap) {
      const told = await deps.notifier.send(overCap);
      this.#log(`in stock above the price cap; the owner ${told ? "was told" : "could not be told"}`);
    }
    if (gone) {
      const told = await deps.notifier.send(gone);
      this.#log(`no longer in stock; the owner ${told ? "was told" : "could not be told"}`);
    }
    if (daily) {
      const told = await deps.notifier.send(daily);
      this.#log(`daily report ${told ? "sent" : "could not be sent"}`);
    }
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
    if (!next.follow) this.#settled();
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
