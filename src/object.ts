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
  type Json,
  lastOccurrence,
  leftovers,
  listAll,
  loadConfig,
  loadNotify,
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
import { fill, type Key, type Phrase } from "./i18n";
import { runtime } from "./runtime";
import {
  capFor,
  explain,
  type Form,
  type Kind,
  kinds,
  LIST_PAGES,
  NOTIFY_SETTINGS,
  nextName,
  offers,
  only,
  type Project,
  type Row,
  readProject,
  SECRETS,
  type Settings,
  STEP_SETTINGS,
  type Step,
  telegramChat,
  toRecord,
} from "./wizard";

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

/** A log line belongs to a search (checks, polls, stock) or to a purchase (orders, the new server, the paid test). */
export type LogKind = "search" | "purchase";

export interface LogEntry {
  at: number;
  line: string;
}

/** A server the Hetzner project holds now, as the server list shows it. */
export interface Owned {
  /** Hetzner's id of the server, which tells a purchase of the catcher from the others. */
  id: string;
  name: string;
  type: string;
  location: string;
  city: string;
  status: string;
  ipv4: string;
  /** Net monthly price of its type in its location, or empty when Hetzner does not say. */
  monthly: string;
  /** ISO time of creation, or empty. */
  created: string;
}

export interface View {
  state: State;
  /** The lines of the searches, newest first. */
  events: LogEntry[];
  /** The lines of the purchases and paid test orders, newest first. */
  purchases: LogEntry[];
  alarmAt: number | null;
  now: number;
  /** The settings as a page may know them: whether they exist, what is wrong, and no secret. */
  settings: { present: boolean; errors: string[]; shown?: Shown };
  /** The stored settings that are no secret, without the prefix, and the names of the stored secrets. */
  stored: { values: Record<string, string>; secrets: string[] };
}

/** What an action answers: its phrases for the page to translate, and the same in English. */
export interface Answer {
  ok: boolean;
  message: string;
  say: Phrase[];
}

/** One search, from its Arm to its end, as the History page lists it. */
export interface Run {
  run: number;
  armedAt: number;
  endedAt: number | null;
  wanted: { name: string; cap: string }[];
  polls: number;
  outcome: "watching" | "paused" | "stopped" | "bought";
  /** The reason of a stop. */
  reason?: string;
  result?: Result;
}

/** What the server list needs: the rows, or why there are none. */
/**
 * The servers of the project for the Catcher page: the list, why it could not be read, "watching"
 * while a search runs (the page reloads every few seconds and should not spend Hetzner's request
 * limit), or "none" before there is a token.
 */
export type Yours = Owned[] | { say: Phrase[] } | "watching" | "none";

export type Servers =
  | { step: "token" }
  | { step: "failed"; say: Phrase[] }
  | {
      step: "list";
      rows: Row[];
      currency: string;
      wanted: { name: string; cap: string }[];
      locked: boolean;
      /** The servers of the project now, or why they could not be read. */
      owned: Owned[] | { say: Phrase[] };
    };

/** What the setup pages need. `token` asks for the Hetzner token; `form` carries the lists. */
export type Setup =
  | { step: "locked" }
  | { step: "token"; notice?: Answer }
  | { step: "failed"; say: Phrase[] }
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
const PURCHASES_SHOWN = 40;
/** Lines that a poll writes about an order and the purchase, and the purchase settled. */
const PURCHASE_LINE =
  /^(order |bought |the purchase |lookup after the error|action check|rehearsal|Hetzner token deleted)/;
const ORDER_RUNNING: Key = "An order is running; try again in a minute.";
const PICTURE_EVERY = 3_600_000;
const HOUR = 3_600_000;
const RUNS_SHOWN = 100;
const INVALID = "the settings became incomplete; the Catcher page lists what is missing";
const INVALID_SAY: Key = "The settings are not complete yet: the Catcher page lists what is missing.";
const LOCKED: Key =
  "Pause first: the settings cannot change while the catcher is watching or an order is being followed.";
const CHANGED = "hetzner-catcher: the settings were changed on the status page.";
const TOKEN = `${PREFIX}HCLOUD_TOKEN`;
const CURRENCY = `${PREFIX}CURRENCY`;
const TYPES = `${PREFIX}TYPES`;
const LOCATIONS = `${PREFIX}LOCATIONS`;
const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";

function phrase(text: Key, values?: Record<string, string>): Phrase {
  return values ? { text, values } : { text };
}

function answer(ok: boolean, ...say: Phrase[]): Answer {
  return { ok, message: say.map((part) => fill(part.text, part.values)).join(" "), say };
}

function refuse(text: Key, values?: Record<string, string>): Answer {
  return answer(false, phrase(text, values));
}

/** The wanted types of a stored record, in their order, as `name=cap` pairs say them. */
function wantedTypes(record: Settings): { name: string; cap: string }[] {
  const text = record[TYPES];
  if (!text) return [];
  return text
    .split(",")
    .map((pair) => pair.split("=").map((part) => part.trim()))
    .filter(([name]) => name)
    .map(([name, cap]) => ({ name: name as string, cap: cap ?? "" }));
}

/** What a page may know of the stored settings: the values, the names of the secrets, a proposed ntfy topic. */
export interface Known {
  values: Record<string, string>;
  secrets: string[];
  topic?: string;
}

function known(record: Settings): Known {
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
  return { values, secrets, topic };
}

/** Why a read from Hetzner failed, in the words of the catcher: never more than an error's class. */
function reason(error: unknown): string {
  return error instanceof ApiError
    ? `${error.status} ${error.code}`
    : error instanceof Transient
      ? error.message
      : `unexpected ${errorName(error)}`;
}

/** The servers of the project, or why they could not be read. */
async function owned(api: Hetzner, places: Json[]): Promise<Owned[] | { say: Phrase[] }> {
  try {
    return ownedServers(await listAll(api, "/servers", "servers", {}, LIST_PAGES), places);
  } catch (error) {
    return { say: [phrase("Your servers could not be read from Hetzner: {why}.", { why: reason(error) })] };
  }
}

/** The servers of a listing, newest first, with the price of their type in their location. */
function ownedServers(servers: Json[], places: Json[]): Owned[] {
  const text = (value: unknown): string =>
    typeof value === "string" || typeof value === "number" ? String(value) : "";
  const cities = new Map(places.map((place) => [text(place.name), text(place.city)]));
  return servers
    .map((server): Owned => {
      const kind = (server.server_type ?? {}) as Json;
      const location = text((server.location as Json | undefined)?.name);
      const prices = (Array.isArray(kind.prices) ? kind.prices : []) as Json[];
      const price = prices.find((entry) => entry.location === location);
      const net = (server.public_net ?? {}) as Json;
      return {
        id: text(server.id),
        name: text(server.name),
        type: text(kind.name),
        location,
        city: cities.get(location) ?? "",
        status: text(server.status),
        ipv4: text((net.ipv4 as Json | undefined)?.ip),
        monthly: text((price?.price_monthly as Json | undefined)?.net),
        created: text(server.created),
      };
    })
    .sort((left, right) => right.created.localeCompare(left.created) || left.name.localeCompare(right.name));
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
    // The kind and the search of a line came later: older lines have neither.
    const columns = ctx.storage.sql.exec<{ name: string }>("PRAGMA table_info(events)").toArray();
    if (!columns.some((column) => column.name === "kind")) {
      ctx.storage.sql.exec("ALTER TABLE events ADD COLUMN kind TEXT");
      ctx.storage.sql.exec("ALTER TABLE events ADD COLUMN run INTEGER");
    }
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS runs (run INTEGER PRIMARY KEY, armed_at INTEGER NOT NULL, ended_at INTEGER, " +
        "wanted TEXT NOT NULL, polls INTEGER NOT NULL DEFAULT 0, outcome TEXT NOT NULL, detail TEXT)",
    );
  }

  #state(): State {
    return this.ctx.storage.kv.get<State>("state") ?? { phase: "idle", run: 0, polls: 0 };
  }

  #change(change: (state: State) => void): State {
    const before = this.#state();
    const state = this.#state();
    change(state);
    this.ctx.storage.kv.put("state", state);
    this.#remember(before, state);
    return state;
  }

  /**
   * The history follows the state: an Arm opens a row, leaving "armed" closes it, and a purchase
   * is written to the row of its run whenever its record changes. Done here so no path is missed.
   */
  #remember(before: State, after: State): void {
    const sql = this.ctx.storage.sql;
    if (after.run !== before.run && after.phase === "armed") {
      const wanted = this.#config()?.types ?? [];
      sql.exec(
        "INSERT OR REPLACE INTO runs (run, armed_at, wanted, outcome) VALUES (?, ?, ?, 'watching')",
        after.run,
        after.armedAt ?? runtime.now(),
        JSON.stringify(wanted),
      );
    }
    if (before.phase === "armed" && after.phase !== "armed" && after.run === before.run) {
      const outcome = after.phase === "bought" ? "bought" : after.phase === "stopped" ? "stopped" : "paused";
      const detail = after.phase === "stopped" ? (after.reason ?? null) : null;
      sql.exec(
        "UPDATE runs SET ended_at = ?, polls = ?, outcome = ?, detail = ? WHERE run = ?",
        runtime.now(),
        after.polls,
        outcome,
        detail,
        after.run,
      );
    }
    if (after.phase === "bought" && after.result && JSON.stringify(after.result) !== JSON.stringify(before.result)) {
      sql.exec(
        "UPDATE runs SET outcome = 'bought', ended_at = COALESCE(ended_at, ?), detail = ? WHERE run = ?",
        runtime.now(),
        JSON.stringify(after.result),
        after.run,
      );
    }
  }

  /** Every line says what it belongs to, in the storage and in the Worker log. */
  #log = (line: string): void => {
    const state = this.#state();
    const kind: LogKind = state.job || state.follow || PURCHASE_LINE.test(line) ? "purchase" : "search";
    console.log(`${kind}: ${line}`);
    const sql = this.ctx.storage.sql;
    sql.exec("INSERT INTO events (at, line, kind, run) VALUES (?, ?, ?, ?)", runtime.now(), line, kind, state.run);
    // Each kind keeps its own last lines, so polls never push a purchase out.
    const same = kind === "purchase" ? "kind = 'purchase'" : "kind IS NOT 'purchase'";
    sql.exec(
      `DELETE FROM events WHERE ${same} AND id NOT IN (SELECT id FROM events WHERE ${same} ORDER BY id DESC LIMIT ?)`,
      EVENTS_KEPT,
    );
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
  /**
   * Writes the settings and tells the channel that was in force. `marks` is given for the channel
   * alone: the fingerprints before and after, computed by the caller before its last check, so
   * nothing is awaited between that check and the write.
   */
  async #store(next: Settings, before: Config | undefined, marks?: { old?: string; mark?: string }): Promise<Phrase[]> {
    const text = (record: Settings = {}): string => JSON.stringify(Object.entries(record).sort());
    const changed = text(next) !== text(this.#record());
    if (marks) {
      // Only the channel changed, and it has just taken a test message: what was checked still
      // holds, so a running search is not checked again.
      const { old, mark } = marks;
      this.ctx.storage.kv.put("settings", next);
      this.#change((state) => {
        if (old !== undefined && state.verified === old) state.verified = mark;
      });
      this.#log(
        changed
          ? `notification channel saved: ${next[`${PREFIX}NOTIFY`] ?? "none"}`
          : "notification channel saved, unchanged",
      );
    } else {
      this.ctx.storage.kv.put("settings", next);
      this.#forgetChecks();
      this.#log(changed ? "settings saved" : "settings saved, unchanged");
    }
    if (!changed || !before || before.notify.channel === "none") return [];
    // One attempt: it is a warning for the owner in case somebody else holds the admin key.
    const notifier = new Notifier(before.notify, httpSend(runtime.fetch), runtime.sleep, this.#log);
    const told = await notifier.send(CHANGED, 1);
    const channel = before.notify.channel;
    return [
      phrase(
        told
          ? "The {channel} channel that was in force was told."
          : "The {channel} channel that was in force could not be told.",
        { channel },
      ),
    ];
  }

  #forgetChecks(): void {
    this.#change((state) => {
      state.verified = state.report = state.lastPollAt = undefined;
      state.picture = state.pictureLogged = state.pictureLoggedAt = undefined;
    });
  }

  /**
   * The token has no use once the purchase is settled, so it does not stay in storage. The other
   * settings stay: they fill the form of the next search.
   */
  #settled(): void {
    const record = this.#record();
    if (!record || !(TOKEN in record)) return;
    delete record[TOKEN];
    const name = record[`${PREFIX}NAME`];
    if (name) record[`${PREFIX}NAME`] = nextName(name);
    this.ctx.storage.kv.put("settings", record);
    this.#log("Hetzner token deleted: the purchase is settled");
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

  /** The answer of `/healthz`: the object runs and its storage reads. Nothing about the state. */
  ping(): boolean {
    this.ctx.storage.kv.get("state");
    return true;
  }

  async view(): Promise<View> {
    const lines = (where: string, limit: number): LogEntry[] =>
      this.ctx.storage.sql
        .exec<{ at: number; line: string }>(
          `SELECT at, line FROM events WHERE ${where} ORDER BY id DESC LIMIT ?`,
          limit,
        )
        .toArray();
    const events = lines("kind IS NOT 'purchase'", EVENTS_SHOWN);
    const purchases = lines("kind = 'purchase'", PURCHASES_SHOWN);
    const state = this.#state();
    // A digest of the settings, secrets included: nobody outside needs it.
    delete state.verified;
    const loaded = this.#loaded();
    const settings =
      "config" in loaded
        ? { present: true, errors: [], shown: show(loaded.config) }
        : { present: loaded.present, errors: loaded.errors };
    const { values, secrets } = known(this.#record() ?? {});
    return {
      state,
      events,
      purchases,
      alarmAt: await this.ctx.storage.getAlarm(),
      now: runtime.now(),
      settings,
      stored: { values, secrets },
    };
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
      if (error instanceof ApiError) {
        return refuse("Hetzner refused the token: {status} {code}.", {
          status: String(error.status),
          code: error.code,
        });
      }
      if (error instanceof Transient)
        return refuse("Hetzner could not be reached: {why}. Try again.", { why: error.message });
      return refuse("The token could not be checked: unexpected {why}.", { why: errorName(error) });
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
    const prices = dropped
      ? [phrase("The highest prices were in {old} and were removed: choose them again.", { old: old as string })]
      : [];
    return answer(
      true,
      phrase("The token works. Your account is billed in {currency}.", { currency }),
      ...prices,
      ...told,
    );
  }

  /** What is stored, without a secret: for the steps that read nothing from Hetzner. Works while watching. */
  async known(): Promise<Known> {
    return known(this.#record() ?? {});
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
        const values = { status: String(error.status), code: error.code };
        return {
          step: "token",
          notice: refuse("Hetzner refuses the stored token: {status} {code}. Enter a new one.", values),
        };
      }
      const why = error instanceof Transient ? error.message : `unexpected ${errorName(error)}`;
      return {
        step: "failed",
        say: [phrase("The project could not be read from Hetzner: {why}. Nothing was changed.", { why })],
      };
    }
    const { values, secrets, topic } = known(record);
    // Before the form was saved once, only the token and the currency are stored: nothing to complain about yet.
    const loaded = Object.keys(record).length > 2 ? loadConfig(record) : { errors: [] };
    return { step: "form", project, values, secrets, topic, errors: "errors" in loaded ? loaded.errors : [] };
  }

  /**
   * One step of the wizard: only the settings of that step change, the others stay as stored.
   * The notification step has its own method, because it may also change while watching.
   */
  async saveStep(step: Step, form: Form): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    const stored = this.#record();
    if (!stored?.[TOKEN]) return refuse("Enter the Hetzner API token first.");
    const settings = STEP_SETTINGS[step];
    const next = only(stored, toRecord(form, stored), settings);
    const told = await this.#store(next, this.#config());
    // Kept as typed, so the step shows it again; the wizard goes on only once its own part is usable.
    const loaded = loadConfig(next);
    // Too many combinations is reported against the types, but adding locations causes it too.
    const mine = (error: string): boolean =>
      settings.some((name) => error.includes(PREFIX + name)) ||
      (settings.includes("LOCATIONS") && error.includes("combinations"));
    const own = "errors" in loaded ? loaded.errors.filter(mine) : [];
    return own.length
      ? answer(
          false,
          phrase("Saved, but this is not complete yet:"),
          ...explain(own).map((text) => phrase(text)),
          ...told,
        )
      : answer(true, phrase("Saved."), ...told);
  }

  /**
   * The notification channel alone. It may change while a search runs, though not while an
   * order is followed: the new channel takes one test message first, and nothing changes when
   * it fails, so a search never goes on with a channel that does not reach the owner.
   */
  async saveNotify(form: Form): Promise<Answer> {
    // A poll may be sending an order right now: its state says so only once Hetzner answered, and
    // it tells with the channel it read at its start. So a running alarm counts as an order too.
    const ordering = (): boolean => {
      const state = this.#state();
      return Boolean(this.#alarmRunning || state.job || state.follow);
    };
    if (ordering()) return refuse(ORDER_RUNNING);
    const draft = (): Settings | undefined => {
      const stored = this.#record();
      return stored?.[TOKEN] ? only(stored, toRecord(form, stored), NOTIFY_SETTINGS) : undefined;
    };
    const next = draft();
    if (!next) return refuse("Enter the Hetzner API token first.");
    let chat: string | undefined;
    const bot = next[`${PREFIX}TELEGRAM_BOT_TOKEN`];
    if (form.find && bot) {
      chat = await telegramChat(httpSend(runtime.fetch), bot);
      if (!chat) {
        return refuse("No message to your bot was found: send it one and try again, or type the chat id.");
      }
      next[`${PREFIX}TELEGRAM_CHAT_ID`] = chat;
    }
    const loaded = loadNotify(next);
    if ("errors" in loaded) {
      return answer(
        false,
        phrase("The notification settings are not complete; nothing was changed:"),
        ...explain(loaded.errors).map((text) => phrase(text)),
      );
    }
    const channel = loaded.notify.channel;
    if (channel !== "none") {
      const notifier = new Notifier(loaded.notify, httpSend(runtime.fetch), runtime.sleep, this.#log);
      if (!(await notifier.send("hetzner-catcher: test message. Notifications arrive here from now on.", 1))) {
        return refuse("The test message could not be sent by {channel}; nothing was changed.", { channel });
      }
    }
    // The channel was asked meanwhile, and the object served other requests: look again. The
    // channel fields saved are the ones just tested; the rest comes from the record as it is now.
    // The fingerprints are awaited first, so the last checks come right before the write.
    const latest = this.#record();
    if (!latest?.[TOKEN]) return refuse("Enter the Hetzner API token first.");
    const record = only(latest, next, NOTIFY_SETTINGS);
    const before = this.#config();
    const full = loadConfig(record);
    const old = before ? await fingerprint(before) : undefined;
    const mark = "config" in full ? await fingerprint(full.config) : undefined;
    if (ordering()) return refuse(ORDER_RUNNING);
    if (JSON.stringify(this.#record()) !== JSON.stringify(latest)) {
      return refuse("The settings were changed meanwhile; nothing was changed. Try again.");
    }
    const told = await this.#store(record, before, { old, mark });
    const sent =
      channel === "none"
        ? phrase("Saved. Nothing is sent from now on.")
        : phrase("Saved. A test message was sent by {channel}.", { channel });
    return answer(true, sent, ...told);
  }

  /** The searches, newest first. */
  async history(): Promise<Run[]> {
    type Stored = {
      run: number;
      armed_at: number;
      ended_at: number | null;
      wanted: string;
      polls: number;
      outcome: string;
      detail: string | null;
    };
    const state = this.#state();
    return this.ctx.storage.sql
      .exec<Stored>("SELECT * FROM runs ORDER BY run DESC LIMIT ?", RUNS_SHOWN)
      .toArray()
      .map((row) => {
        const run: Run = {
          run: row.run,
          armedAt: row.armed_at,
          endedAt: row.ended_at,
          wanted: JSON.parse(row.wanted),
          // The stored count is written when a search ends; the running one counts in the state.
          polls: row.outcome === "watching" && row.run === state.run ? state.polls : row.polls,
          outcome: row.outcome as Run["outcome"],
        };
        if (row.outcome === "bought" && row.detail) run.result = JSON.parse(row.detail) as Result;
        if (row.outcome === "stopped" && row.detail) run.reason = row.detail;
        return run;
      });
  }

  /** Every type in every location, read with the stored token. Only GET requests. */
  async servers(): Promise<Servers> {
    const record = this.#record();
    const token = record?.[TOKEN];
    if (!record || !token) return { step: "token" };
    const api = new Hetzner(token, httpSend(runtime.fetch));
    let rows: Row[];
    let places: Json[];
    try {
      const types = await listAll(api, "/server_types", "server_types", {}, LIST_PAGES);
      places = await listAll(api, "/locations", "locations", {}, LIST_PAGES);
      rows = offers(types, places);
    } catch (error) {
      if (error instanceof ApiError) {
        const values = { status: String(error.status), code: error.code };
        return {
          step: "failed",
          say: [phrase("Hetzner refuses the stored token: {status} {code}. Enter a new one.", values)],
        };
      }
      const why = error instanceof Transient ? error.message : `unexpected ${errorName(error)}`;
      return { step: "failed", say: [phrase("The server list could not be read from Hetzner: {why}.", { why })] };
    }
    return {
      step: "list",
      rows,
      currency: record[CURRENCY] ?? "",
      wanted: wantedTypes(record),
      locked: running(this.#state()),
      owned: await owned(api, places),
    };
  }

  /** The servers of the project for the Catcher page. Only GET requests, and none while watching. */
  async yours(): Promise<Yours> {
    const token = this.#record()?.[TOKEN];
    if (!token) return "none";
    if (running(this.#state())) return "watching";
    const api = new Hetzner(token, httpSend(runtime.fetch));
    let places: Json[];
    try {
      places = await listAll(api, "/locations", "locations", {}, LIST_PAGES);
    } catch (error) {
      return { say: [phrase("Your servers could not be read from Hetzner: {why}.", { why: reason(error) })] };
    }
    return owned(api, places);
  }

  /**
   * Put a type on the catch list or take it off. A new one goes last, with today's price as its
   * cap, and its `location`, the one of the row it was added from, goes last among the locations
   * unless it is there already. Removing takes off the type only.
   */
  async catchList(type: string, add: boolean, location = ""): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    const record = this.#record();
    const token = record?.[TOKEN];
    if (!record || !token) return refuse("Enter the Hetzner API token first.");
    const wanted = wantedTypes(record);
    const listed = wanted.some((entry) => entry.name === type);
    if (add) {
      if (listed) return refuse("{type} is already on the catch list.", { type });
      let found: Kind | undefined;
      try {
        found = kinds(
          await listAll(new Hetzner(token, httpSend(runtime.fetch)), "/server_types", "server_types", {}, LIST_PAGES),
        ).find((kind) => kind.name === type);
      } catch (error) {
        const why =
          error instanceof ApiError
            ? `${error.status} ${error.code}`
            : error instanceof Transient
              ? error.message
              : `unexpected ${errorName(error)}`;
        return refuse("The server list could not be read from Hetzner: {why}.", { why });
      }
      if (!found) return refuse("Hetzner offers no type {type} that can be ordered.", { type });
      if (!found.locations.includes(location)) {
        return refuse("Hetzner offers no {type} in {location}.", { type, location });
      }
      // Hetzner was asked meanwhile, and the object served other requests: look again, and write
      // only into the record as it is now. Settings deleted meanwhile stay deleted.
      if (running(this.#state())) return refuse(LOCKED);
      const now = this.#record();
      if (!now?.[TOKEN]) return refuse("Enter the Hetzner API token first.");
      const current = wantedTypes(now);
      if (current.some((entry) => entry.name === type)) return refuse("{type} is already on the catch list.", { type });
      return this.#writeTypes(now, [...current, { name: type, cap: capFor(found.price) }], type, location);
    }
    if (!listed) return refuse("{type} is not on the catch list.", { type });
    const next = wanted.filter((entry) => entry.name !== type);
    if (next.length === 0)
      return refuse("{type} is the only type on the catch list: add another before removing it.", { type });
    return this.#writeTypes(record, next, type);
  }

  /** Take every type off the catch list. Until one is added again the settings are not complete. */
  async clearCatchList(): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    const record = this.#record();
    if (!record?.[TYPES]) return refuse("The catch list is already empty.");
    const next: Settings = { ...record };
    delete next[TYPES];
    const told = await this.#store(next, this.#config());
    return answer(true, phrase("The catch list is empty now. Add a type before you start watching."), ...told);
  }

  /** The wanted types as `next` says, and with `location` (only when adding) among the locations. */
  async #writeTypes(
    record: Settings,
    next: { name: string; cap: string }[],
    type: string,
    location?: string,
  ): Promise<Answer> {
    const changed: Settings = { ...record, [TYPES]: next.map((entry) => `${entry.name}=${entry.cap}`).join(",") };
    const places = (record[LOCATIONS] ?? "").split(",").filter(Boolean);
    const placed = location !== undefined && !places.includes(location);
    if (placed) changed[LOCATIONS] = [...places, location].join(",");
    const told = await this.#store(changed, this.#config());
    if (location === undefined) return answer(true, phrase("{type} is off the catch list.", { type }), ...told);
    const values = { type, cap: next.at(-1)?.cap ?? "", currency: record[CURRENCY] ?? "", location };
    return answer(
      true,
      placed
        ? phrase(
            "{type} is added, up to {cap} {currency} per month, and {location} is added to your locations. Change both under What to catch.",
            values,
          )
        : phrase(
            "{type} is added, up to {cap} {currency} per month; {location} is among your locations already. Change the limit under What to catch.",
            values,
          ),
      ...told,
    );
  }

  async deleteSettings(): Promise<Answer> {
    if (running(this.#state())) return refuse(LOCKED);
    if (!this.ctx.storage.kv.delete("settings")) return refuse("There are no settings to delete.");
    this.#forgetChecks();
    this.#log("settings deleted");
    return answer(
      true,
      phrase("Settings deleted, the Hetzner token included. Revoke the token if it is of no more use."),
    );
  }

  async preflight(): Promise<Answer> {
    const config = this.#config();
    if (!config) return refuse(INVALID_SAY);
    if (this.#state().job) return refuse("The paid test order is still running.");
    const report = await preflight(this.#deps(config), config);
    this.#change((state) => {
      state.report = { title: "Preflight", at: runtime.now(), ...report };
    });
    return answer(report.passed, phrase(report.passed ? "Test passed." : "Test failed; see the report."));
  }

  async arm(): Promise<Answer> {
    const state = this.#state();
    if (state.job) return refuse("The paid test order is still running.");
    if (state.phase === "armed") return refuse("The catcher is already watching.");
    if (state.phase === "bought") return refuse("A server was bought: clear the result first.");
    if (!this.#config()) return refuse(INVALID_SAY);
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
    return answer(true, phrase("Watching. The start checks run now, before the first look at the stock."));
  }

  async disarm(): Promise<Answer> {
    if (this.#state().phase !== "armed") return refuse("The catcher is not watching.");
    this.#change((state) => {
      state.phase = "idle";
    });
    await this.ctx.storage.deleteAlarm();
    this.#log("disarmed");
    return answer(true, phrase("Paused. Nothing is ordered until you start watching again."));
  }

  /** Forget a result, bought or stopped. An Arm afterwards finds a server that still exists. */
  async reset(): Promise<Answer> {
    const state = this.#state();
    if (state.phase !== "bought" && state.phase !== "stopped") return refuse("There is no result to clear.");
    if (state.follow) return refuse("The new server is still being created.");
    this.#change((next) => {
      next.phase = "idle";
      next.result = next.reason = next.verified = undefined;
    });
    this.#log("result forgotten");
    return answer(true, phrase("Cleared. Ready for the next search."));
  }

  async rehearse(): Promise<Answer> {
    const state = this.#state();
    if (state.job) return refuse("The paid test order is still running.");
    if (state.phase === "armed" || state.follow)
      return refuse("Pause first: a paid test order cannot run while the catcher is watching.");
    if (!this.#config()) return refuse(INVALID_SAY);
    this.#change((next) => {
      next.job = newRehearsal();
    });
    this.#log("rehearsal requested");
    await this.ctx.storage.setAlarm(runtime.now());
    return answer(true, phrase("Paid test order started: one real order, deleted right away. The report follows."));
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
