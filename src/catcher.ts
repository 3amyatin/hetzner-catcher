/**
 * Order one Hetzner Cloud server the moment a wanted type is orderable, then stop.
 *
 * Everything here is plain logic: the HTTP transport, the clock and the sleep come in as
 * arguments, so the whole behaviour runs against a fake Hetzner Cloud and fake notification services in the tests.
 */

import { WORKER_KEYS } from "./auth";

export const API = "https://api.hetzner.cloud/v1";
export const TELEGRAM = "https://api.telegram.org";
export const CLOUDFLARE = "https://api.cloudflare.com/client/v4";
export const PUSHOVER = "https://api.pushover.net/1/messages.json";
export const LABEL = ["managed-by", "hetzner-catcher"] as const;
export const REHEARSAL_NAME = "hetzner-catcher-rehearsal";
export const PREFIX = "HETZNER_CATCHER_";
/** Hetzner allows 3600 requests per hour per project; the catcher uses at most half of them. */
export const SECONDS_PER_REQUEST = 2;
export const REQUESTS_PER_POLL = 2;
export const MIN_INTERVAL = SECONDS_PER_REQUEST * REQUESTS_PER_POLL;
export const MAX_INTERVAL = 3600;
export const DEFAULT_INTERVAL = 15;
export const DEFAULT_OVERCAP_REMIND = 1;
export const DEFAULT_REPORT_TIME = "08:00";
export const DEFAULT_TIME_ZONE = "UTC";
export const MAX_OVERCAP_REMIND = 168;
export const USER_DATA_LIMIT = 32 * 1024;
export const ACTION_TIMEOUT = 300;
export const ACTION_STEP = 5;
export const CLEANUP_STEP = 15;
const CLEANUP_ATTEMPTS = 14;
const CLEANUP_EMPTY = 3;
export const CLOSING = "The catcher has stopped. Remove it and revoke its API token.";
const REHEARSAL_CLOSING = "This is the rehearsal: the server is deleted right away. Nothing to do.";
const OUT_OF_STOCK = new Set(["resource_unavailable", "placement_error"]);
const RETRY_LATER = new Set(["conflict", "locked"]);
const PAGE_LIMIT = 20;

/** The request may succeed later; keep polling. */
export class Transient extends Error {
  override name = "Transient";
}

/** The API refused the request for a reason that waiting does not fix. */
export class ApiError extends Error {
  override name = "ApiError";
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(`${status} ${code}${message ? `: ${message}` : ""}`);
    this.status = status;
    this.code = code;
  }
}

/** End the catcher without an order. */
export class Stop extends Error {
  override name = "Stop";
}

/** An answer that does not have the documented shape. Reported by its class name only. */
export class MalformedAnswer extends Error {
  override name = "MalformedAnswer";
}

export type Json = Record<string, unknown>;

/** A plain value of an answer, as it is kept in the stored state. */
export type Scalar = string | number | undefined;

export interface Reply {
  status: number;
  body: string;
}

export type Transport = (method: string, url: string, headers: Record<string, string>, body?: string) => Promise<Reply>;

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface TypeCap {
  name: string;
  cap: string;
}

/** How the owner is told. Exactly one channel; `none` leaves the status page as the only place to look. */
export type Notify =
  | { channel: "telegram"; botToken: string; chatId: string }
  | { channel: "ntfy"; url: string; token?: string }
  | { channel: "pushover"; appToken: string; userKey: string }
  | { channel: "email"; apiToken: string; accountId: string; from: string; to: string }
  | { channel: "none" };

export interface Config {
  token: string;
  notify: Notify;
  name: string;
  types: TypeCap[];
  currency: string;
  locations: string[];
  image: string;
  sshKeys: string[];
  projectMarker?: string;
  interval: number;
  /** A message once a day while armed, saying that the catcher still runs. */
  dailyReport: boolean;
  /** The local time of day of the daily report, `HH:MM` in `timeZone`. */
  reportTime: string;
  /** An IANA time zone such as Europe/Berlin. */
  timeZone: string;
  /** Hours between reminders about wanted types in stock above their cap; 0 tells only when they appear. */
  overCapRemind: number;
  /** Name the cores, memory and disk of a type wherever a message names the type. */
  serverDetails: boolean;
  userData?: string;
}

export interface Offer {
  type: string;
  location: string;
  orderable: boolean;
  price: string;
  cap: string;
  within: boolean;
  /** Cores, memory, disk and architecture, when the API describes them. */
  specs?: string;
}

interface Candidate {
  type: string;
  architecture: string;
  location: string;
  price: string;
}

/** A server that exists because of the catcher: just ordered, or found after a lost answer. */
interface Order {
  server: Json;
  action?: Json;
}

export interface Result {
  status: "bought";
  name: string;
  server_id: Scalar;
  server_type: Scalar;
  location: Scalar;
  ipv4: Scalar;
  ipv6: Scalar;
  price_monthly_net: string;
  currency: string;
  action?: string;
}

export interface Deps {
  api: Hetzner;
  notifier: Notifier;
  sleep: (seconds: number) => Promise<void>;
  log: (line: string) => void;
}

export interface Report {
  passed: boolean;
  lines: string[];
}

/** Only the class name of an error is ever shown: its text may carry a URL or a header. */
export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "Error";
}

function field<T>(source: unknown, key: string): T {
  if (typeof source !== "object" || source === null || !(key in source)) {
    throw new MalformedAnswer(key);
  }
  return (source as Json)[key] as T;
}

/** A string or a number of the answer, wherever it is. Anything else counts as absent. */
function scalar(value: unknown): Scalar {
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}

function optional(source: unknown, key: string): unknown {
  return typeof source === "object" && source !== null ? (source as Json)[key] : undefined;
}

const DECIMAL = /^\d+(\.\d+)?$/;

function decimal(value: unknown): string {
  const text = String(value);
  if (!DECIMAL.test(text)) throw new MalformedAnswer("decimal");
  return text;
}

/** Exact comparison of two decimal strings: -1, 0 or 1. */
export function compareDecimal(left: string, right: string): number {
  const [leftWhole = "", leftPart = ""] = left.split(".");
  const [rightWhole = "", rightPart = ""] = right.split(".");
  const width = Math.max(leftPart.length, rightPart.length);
  const a = BigInt(leftWhole + leftPart.padEnd(width, "0"));
  const b = BigInt(rightWhole + rightPart.padEnd(width, "0"));
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A decimal string rounded half up to two places, for people. */
export function money(value: string): string {
  const [whole = "0", part = ""] = value.split(".");
  let cents = BigInt(whole + part.padEnd(2, "0").slice(0, 2));
  if ((part[2] ?? "0") >= "5") cents += 1n;
  const text = cents.toString().padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

export function httpSend(fetcher: Fetch): Transport {
  return async (method, url, headers, body) => {
    try {
      const response = await fetcher(url, { method, headers, body, signal: AbortSignal.timeout(30_000) });
      return { status: response.status, body: await response.text() };
    } catch (error) {
      throw new Transient(`network: ${errorName(error)}`);
    }
  };
}

export class Hetzner {
  /** Requests sent so far; the wait after a poll is derived from it. */
  requests = 0;
  readonly #headers: Record<string, string>;
  readonly #transport: Transport;

  constructor(token: string, transport: Transport) {
    this.#headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "hetzner-catcher",
    };
    this.#transport = transport;
  }

  async call(method: string, path: string, query?: Record<string, string>, body?: Json): Promise<Json> {
    const url = API + path + (query ? `?${new URLSearchParams(query)}` : "");
    this.requests += 1;
    const reply = await this.#transport(
      method,
      url,
      this.#headers,
      body === undefined ? undefined : JSON.stringify(body),
    );
    let payload: unknown;
    try {
      payload = reply.body ? JSON.parse(reply.body) : {};
    } catch {
      payload = undefined;
    }
    const readable = typeof payload === "object" && payload !== null && !Array.isArray(payload);
    if (reply.status < 400) {
      if (!readable) throw new Transient(`${reply.status} with an unreadable body`);
      return payload as Json;
    }
    const error = readable ? optional(payload, "error") : undefined;
    const code = String(optional(error, "code") || "unknown");
    const message = String(optional(error, "message") || "");
    if (reply.status >= 500 || reply.status === 429 || RETRY_LATER.has(code)) {
      throw new Transient(`${reply.status} ${code}`);
    }
    throw new ApiError(reply.status, code, message);
  }
}

/** One attempt. Undefined when delivered, otherwise why not, in words that hold no secret. */
type Deliver = (text: string) => Promise<string | undefined>;

const JSON_BODY = { "Content-Type": "application/json" };

function delivery(notify: Notify, transport: Transport): Deliver | undefined {
  switch (notify.channel) {
    case "telegram": {
      const url = `${TELEGRAM}/bot${notify.botToken}/sendMessage`;
      return async (text) => {
        const reply = await transport("POST", url, JSON_BODY, JSON.stringify({ chat_id: notify.chatId, text }));
        return reply.status === 200 ? undefined : `HTTP ${reply.status}`;
      };
    }
    case "ntfy": {
      const headers: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8" };
      if (notify.token !== undefined) headers.Authorization = `Bearer ${notify.token}`;
      return async (text) => {
        const reply = await transport("POST", notify.url, headers, text);
        return reply.status === 200 ? undefined : `HTTP ${reply.status}`;
      };
    }
    case "pushover": {
      const headers = { "Content-Type": "application/x-www-form-urlencoded" };
      return async (text) => {
        // The first line is the title. Pushover refuses a message over 1024 characters or a title over 250.
        const [title = "", ...rest] = text.split("\n");
        const body = new URLSearchParams({
          token: notify.appToken,
          user: notify.userKey,
          title: [...title].slice(0, 250).join(""),
          message: [...(rest.join("\n").trim() || title)].slice(0, 1024).join(""),
        });
        const reply = await transport("POST", PUSHOVER, headers, body.toString());
        return reply.status === 200 ? undefined : `HTTP ${reply.status}`;
      };
    }
    case "email": {
      const url = `${CLOUDFLARE}/accounts/${notify.accountId}/email/sending/send`;
      const headers = { ...JSON_BODY, Authorization: `Bearer ${notify.apiToken}` };
      return async (text) => {
        // The first line is the subject: every message starts with what happened.
        const subject = text.split("\n", 1)[0] as string;
        const body = JSON.stringify({ from: notify.from, to: notify.to, subject, text });
        const reply = await transport("POST", url, headers, body);
        if (reply.status !== 200) return `HTTP ${reply.status}`;
        const answer = JSON.parse(reply.body) as Json;
        if (answer.success !== true) return "the answer does not say success";
        const lost = [optional(answer.result, "permanent_bounces"), optional(answer.result, "suppressed_recipients")];
        return lost.some((entry) => Array.isArray(entry) && entry.length > 0) ? "the recipient is refused" : undefined;
      };
    }
    case "none":
      return undefined;
  }
}

/** Tells the owner through the one chosen channel: by default three attempts, five seconds apart. */
export class Notifier {
  readonly channel: Notify["channel"];
  readonly #deliver: Deliver | undefined;
  readonly #sleep: (seconds: number) => Promise<void>;
  readonly #log: (line: string) => void;

  constructor(
    notify: Notify,
    transport: Transport,
    sleep: (seconds: number) => Promise<void>,
    log: (line: string) => void,
  ) {
    this.channel = notify.channel;
    this.#deliver = delivery(notify, transport);
    this.#sleep = sleep;
    this.#log = log;
  }

  /** True when the message was delivered, or when the owner chose not to be told. */
  async send(text: string, attempts = 3): Promise<boolean> {
    if (!this.#deliver) return true;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (attempt > 1) await this.#sleep(5);
      let failure: string | undefined;
      try {
        failure = await this.#deliver(text);
        if (failure === undefined) return true;
      } catch (error) {
        failure = error instanceof Transient ? error.message : errorName(error);
      }
      this.#log(`${this.channel} attempt ${attempt} failed: ${failure}`);
    }
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Configuration

const SETTINGS = [
  "HCLOUD_TOKEN",
  "NOTIFY",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "NTFY_URL",
  "NTFY_TOKEN",
  "PUSHOVER_TOKEN",
  "PUSHOVER_USER",
  "EMAIL_API_TOKEN",
  "EMAIL_ACCOUNT_ID",
  "EMAIL_FROM",
  "EMAIL_TO",
  "NAME",
  "TYPES",
  "CURRENCY",
  "LOCATIONS",
  "IMAGE",
  "SSH_KEYS",
  "PROJECT_MARKER",
  "INTERVAL",
  "DAILY_REPORT",
  "REPORT_TIME",
  "TIME_ZONE",
  "OVERCAP_REMIND",
  "SERVER_DETAILS",
  "USER_DATA",
] as const;
type Setting = (typeof SETTINGS)[number];

const PRINTABLE = /^[\x21-\x7e]+$/;
const HOSTNAME = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const SLUG = /^[a-z0-9-]+$/;
const CAP = /^\d{1,6}(\.\d{1,4})?$/;
const CHANNELS = ["telegram", "ntfy", "pushover", "email", "none"] as const;
const PUSHOVER_KEY = /^[A-Za-z0-9]{30}$/;
const NTFY_URL = /^https:\/\/[a-z0-9.-]+(:\d+)?\/[A-Za-z0-9_-]{1,64}$/;
const ADDRESS = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const ADMIN_KEY_LENGTH = 24;
/**
 * One invocation on the free plan may make 50 outgoing requests. The poll that also runs the
 * start checks needs about 20, one per SSH key and one per order; these two limits keep it below.
 */
export const MAX_CANDIDATES = 24;
export const MAX_SSH_KEYS = 6;

function validAdminKey(value: string): boolean {
  return PRINTABLE.test(value) && value.length >= ADMIN_KEY_LENGTH;
}

const ADMIN_KEY = `${PREFIX}ADMIN_KEY`;

/**
 * The admin key when it is usable. It is the sign-in key of the Worker; besides it the Worker
 * holds only the optional sign-in and heartbeat settings of `auth.ts`. Every setting of the
 * catcher itself is kept by the catcher.
 */
export function adminKey(environment: Record<string, unknown>): string | undefined {
  const value = environment[ADMIN_KEY];
  return typeof value === "string" && validAdminKey(value.trim()) ? value.trim() : undefined;
}

/** Settings still bound to the Worker from the time they were its secrets. They are not read. */
export function leftovers(environment: Record<string, unknown>): string[] {
  return Object.keys(environment)
    .filter((key) => key.startsWith(PREFIX) && key !== ADMIN_KEY && !WORKER_KEYS.includes(key))
    .sort()
    .map((key) => `${key} is still set on the Worker and is no longer read: delete it there`);
}

function list(value: string): string[] {
  return value.split(",").map((entry) => entry.trim());
}

function unique(values: string[]): boolean {
  return new Set(values).size === values.length;
}

type Values = Partial<Record<Setting, string>>;
type Needed = (setting: Setting, valid: (value: string) => boolean, rule: string) => string;
type Bad = (setting: Setting, rule: string) => void;

/** The known settings of a record, trimmed. Unknown and non-text settings go to `errors`. */
function readValues(environment: Record<string, unknown>, errors: string[]): Values {
  const values: Values = {};
  for (const [key, value] of Object.entries(environment)) {
    if (!key.startsWith(PREFIX)) continue;
    const setting = key.slice(PREFIX.length) as Setting;
    if (!SETTINGS.includes(setting)) {
      errors.push(`unknown setting ${key}`);
    } else if (typeof value !== "string") {
      errors.push(`${key} is not text`);
    } else if (setting === "USER_DATA") {
      if (value !== "") values[setting] = value;
    } else if (value.trim() !== "") {
      values[setting] = value.trim();
    }
  }
  return values;
}

function checks(values: Values, errors: string[]): { bad: Bad; required: Needed } {
  const bad: Bad = (setting, rule) => {
    errors.push(`${PREFIX}${setting} ${rule}`);
  };
  const required: Needed = (setting, valid, rule) => {
    const value = values[setting];
    if (value === undefined) bad(setting, "is missing");
    else if (!valid(value)) bad(setting, rule);
    return value ?? "";
  };
  return { bad, required };
}

/** The notification channel. Only the settings of the chosen channel are read. */
function readNotify(values: Values, bad: Bad, required: Needed): Notify {
  const printable = (value: string): boolean => PRINTABLE.test(value);
  const channel = required(
    "NOTIFY",
    (value) => (CHANNELS as readonly string[]).includes(value),
    `is not one of ${CHANNELS.join(", ")}`,
  ) as Notify["channel"];
  let notify: Notify = { channel: "none" };
  if (channel === "telegram") {
    notify = {
      channel,
      botToken: required("TELEGRAM_BOT_TOKEN", printable, "has whitespace or control characters"),
      chatId: required("TELEGRAM_CHAT_ID", (value) => /^(-?\d+|@\w{5,})$/.test(value), "is not a number or @name"),
    };
  } else if (channel === "ntfy") {
    const url = required("NTFY_URL", (value) => NTFY_URL.test(value), "is not an https address of one topic");
    if (values.NTFY_TOKEN !== undefined && !printable(values.NTFY_TOKEN)) {
      bad("NTFY_TOKEN", "has whitespace or control characters");
    }
    notify = { channel, url, token: values.NTFY_TOKEN };
  } else if (channel === "pushover") {
    const key = (value: string): boolean => PUSHOVER_KEY.test(value);
    notify = {
      channel,
      appToken: required("PUSHOVER_TOKEN", key, "is not 30 letters and digits"),
      userKey: required("PUSHOVER_USER", key, "is not 30 letters and digits"),
    };
  } else if (channel === "email") {
    const address = (value: string): boolean => ADDRESS.test(value);
    notify = {
      channel,
      apiToken: required("EMAIL_API_TOKEN", printable, "has whitespace or control characters"),
      accountId: required(
        "EMAIL_ACCOUNT_ID",
        (value) => /^[0-9a-f]{32}$/.test(value),
        "is not a Cloudflare account id",
      ),
      from: required("EMAIL_FROM", address, "is not an e-mail address"),
      to: required("EMAIL_TO", address, "is not an e-mail address"),
    };
  }
  return notify;
}

/** The channel of a record alone: it can change while a search runs, the other settings stay. */
export function loadNotify(environment: Record<string, unknown>): { notify: Notify } | { errors: string[] } {
  const errors: string[] = [];
  const values = readValues(environment, errors);
  const { bad, required } = checks(values, errors);
  const notify = readNotify(values, bad, required);
  return errors.length ? { errors } : { notify };
}

/**
 * Read every setting from the stored record. Returns the configuration, or the list of
 * problems naming the settings and never a value.
 */
export function loadConfig(environment: Record<string, unknown>): { config: Config } | { errors: string[] } {
  const errors: string[] = [];
  const values = readValues(environment, errors);
  const { bad, required } = checks(values, errors);
  const printable = (value: string): boolean => PRINTABLE.test(value);

  // A line break inside a secret would end up in an HTTP header or URL and in an error text.
  const token = required("HCLOUD_TOKEN", printable, "has whitespace or control characters");
  const notify = readNotify(values, bad, required);
  const name = required(
    "NAME",
    (value) => HOSTNAME.test(value) && value !== REHEARSAL_NAME,
    `is not a lowercase hostname, or is the reserved name ${REHEARSAL_NAME}`,
  );
  const currency = required("CURRENCY", (value) => /^[A-Z]{3}$/.test(value), "is not a three-letter currency code");
  const image = required("IMAGE", printable, "has whitespace or control characters");
  const locations = list(
    required(
      "LOCATIONS",
      (value) => list(value).every((entry) => SLUG.test(entry)) && unique(list(value)),
      "needs unique location names separated by commas",
    ),
  );
  const sshKeys = list(
    required(
      "SSH_KEYS",
      (value) => {
        const keys = list(value);
        return keys.length <= MAX_SSH_KEYS && keys.every((entry) => entry !== "") && unique(keys);
      },
      `needs at most ${MAX_SSH_KEYS} unique key names separated by commas`,
    ),
  );

  const types: TypeCap[] = [];
  const given = required("TYPES", () => true, "");
  for (const pair of given ? list(given) : []) {
    const [type = "", cap = "", more] = pair.split("=").map((part) => part.trim());
    if (!SLUG.test(type) || more !== undefined || !CAP.test(cap) || compareDecimal(cap, "0") <= 0) {
      bad(
        "TYPES",
        "needs pairs like cx43=16.00 separated by commas, each cap a positive decimal with at most 4 places",
      );
      break;
    }
    if (types.some((entry) => entry.name === type)) {
      bad("TYPES", `names ${type} twice`);
      break;
    }
    types.push({ name: type, cap });
  }
  if (types.length * locations.length > MAX_CANDIDATES) {
    bad("TYPES", `times the locations gives more than ${MAX_CANDIDATES} combinations, too many for one poll`);
  }

  const projectMarker = values.PROJECT_MARKER;
  if (projectMarker !== undefined && (!HOSTNAME.test(projectMarker) || projectMarker === name)) {
    bad("PROJECT_MARKER", "is not a lowercase hostname different from the server name");
  }

  let interval = DEFAULT_INTERVAL;
  if (values.INTERVAL !== undefined) {
    interval = /^\d{1,4}$/.test(values.INTERVAL) ? Number(values.INTERVAL) : Number.NaN;
    if (!(interval >= MIN_INTERVAL && interval <= MAX_INTERVAL)) {
      bad("INTERVAL", `is not a whole number of seconds from ${MIN_INTERVAL} to ${MAX_INTERVAL}`);
    }
  }

  // On unless switched off.
  const dailyReport = values.DAILY_REPORT !== "off";
  if (values.DAILY_REPORT !== undefined && values.DAILY_REPORT !== "on" && values.DAILY_REPORT !== "off") {
    bad("DAILY_REPORT", "is not on or off");
  }

  const reportTime = values.REPORT_TIME ?? DEFAULT_REPORT_TIME;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reportTime)) bad("REPORT_TIME", "is not a time of day like 08:00");
  const timeZone = values.TIME_ZONE ?? DEFAULT_TIME_ZONE;
  if (!knownZone(timeZone)) bad("TIME_ZONE", "is not a time zone like Europe/Berlin");

  let overCapRemind = DEFAULT_OVERCAP_REMIND;
  if (values.OVERCAP_REMIND !== undefined) {
    overCapRemind = /^\d{1,3}$/.test(values.OVERCAP_REMIND) ? Number(values.OVERCAP_REMIND) : Number.NaN;
    if (!(overCapRemind >= 0 && overCapRemind <= MAX_OVERCAP_REMIND)) {
      bad("OVERCAP_REMIND", `is not a whole number of hours from 0 to ${MAX_OVERCAP_REMIND}`);
    }
  }

  // On unless switched off.
  const serverDetails = values.SERVER_DETAILS !== "off";
  if (values.SERVER_DETAILS !== undefined && values.SERVER_DETAILS !== "on" && values.SERVER_DETAILS !== "off") {
    bad("SERVER_DETAILS", "is not on or off");
  }

  const userData = values.USER_DATA;
  if (userData !== undefined && new TextEncoder().encode(userData).length > USER_DATA_LIMIT) {
    bad("USER_DATA", "is larger than 32 KiB");
  }

  if (errors.length) return { errors };
  return {
    config: {
      token,
      notify,
      name,
      types,
      currency,
      locations,
      image,
      sshKeys,
      projectMarker,
      interval,
      dailyReport,
      reportTime,
      timeZone,
      overCapRemind,
      serverDetails,
      userData,
    },
  };
}

/** The effective configuration for the operator. Secrets are shown as `set`. */
export function describeConfig(config: Config): [string, string][] {
  return [
    ["Server name", config.name],
    ["Types and caps", config.types.map((entry) => `${entry.name} up to ${entry.cap}`).join(", ")],
    ["Currency", config.currency],
    ["Locations", config.locations.join(", ")],
    ["Image", config.image],
    ["SSH keys", config.sshKeys.join(", ")],
    ["Project marker", config.projectMarker ?? "none: project not verified"],
    ["Poll interval", `${config.interval} s`],
    ["Daily report", config.dailyReport ? `at ${config.reportTime} ${config.timeZone}` : "off"],
    [
      "Reminder about types above their cap",
      config.overCapRemind ? `every ${config.overCapRemind} h while in stock` : "off: each offer told once per Arm",
    ],
    ["Server details in messages", config.serverDetails ? "on" : "off"],
    ["User data", config.userData === undefined ? "none" : `${new TextEncoder().encode(config.userData).length} bytes`],
    ["Notifications", NOTIFY_TEXT[config.notify.channel]],
    ["Hetzner API token", "set"],
  ];
}

/** What the pages may know about the configuration: no secret is in it. */
export interface Shown {
  name: string;
  types: TypeCap[];
  locations: string[];
  currency: string;
  /** A tuple does not survive the call out of the Durable Object, so each row is an object. */
  rows: { name: string; value: string }[];
}

export function show(config: Config): Shown {
  const { name, types, locations, currency } = config;
  const rows = describeConfig(config).map(([label, value]) => ({ name: label, value }));
  return { name, types, locations, currency, rows };
}

const NOTIFY_TEXT: Record<Notify["channel"], string> = {
  telegram: "Telegram, bot token and chat id set",
  ntfy: "ntfy, topic address set",
  pushover: "Pushover, application token and user key set",
  email: "e-mail through Cloudflare, token and addresses set",
  none: "none: this page is the only place to look",
};

/** Changes whenever any setting changes, so the start checks run again. Safe to store. */
export async function fingerprint(config: Config): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(config)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------------------------
// Reading the project

export async function findServer(api: Hetzner, name: string): Promise<Json | undefined> {
  return field<Json[]>(await api.call("GET", "/servers", { name }), "servers")[0];
}

export function isOurs(server: Json): boolean {
  return optional(server.labels, LABEL[0]) === LABEL[1];
}

/** Every entry of a listing, 50 per request. More than `pages` requests is taken as an error. */
export async function listAll(
  api: Hetzner,
  path: string,
  key: string,
  query: Record<string, string> = {},
  pages = PAGE_LIMIT,
): Promise<Json[]> {
  const all: Json[] = [];
  let page = 1;
  for (let read = 0; read < pages; read += 1) {
    const answer = await api.call("GET", path, { ...query, per_page: "50", page: String(page) });
    all.push(...field<Json[]>(answer, key));
    const next = optional(optional(answer.meta, "pagination"), "next_page");
    if (typeof next !== "number") return all;
    page = next;
  }
  throw new MalformedAnswer("pagination");
}

/** The currency the account is billed in. Reading it also proves that the token works. */
export async function accountCurrency(api: Hetzner): Promise<string> {
  const currency = optional(optional(await api.call("GET", "/pricing"), "pricing"), "currency");
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) throw new MalformedAnswer("currency");
  return currency;
}

/** Every server type in one request per page. The API filters by one name only. */
export function listTypes(api: Hetzner): Promise<Json[]> {
  return listAll(api, "/server_types", "server_types");
}

function wanted(all: Json[], config: Config): Json[] {
  return config.types.map((entry) => {
    const found = all.find((serverType) => serverType.name === entry.name);
    if (!found) throw new Stop(`server type ${entry.name} does not exist`);
    return found;
  });
}

interface Carried {
  location: string;
  orderable: boolean;
  price: string;
  deprecated: boolean;
}

/** Per wanted location that carries the type: orderable, net monthly price, deprecated there. */
function offers(serverType: Json, locations: string[]): Carried[] {
  const prices = new Map<unknown, string>();
  for (const entry of field<Json[]>(serverType, "prices")) {
    prices.set(entry.location, decimal(field(field(entry, "price_monthly"), "net")));
  }
  const carried = new Map<unknown, Json>();
  for (const entry of field<Json[]>(serverType, "locations")) carried.set(entry.name, entry);
  const found: Carried[] = [];
  for (const location of locations) {
    const place = carried.get(location);
    const price = prices.get(location);
    if (place && price !== undefined) {
      found.push({ location, orderable: Boolean(place.available), price, deprecated: Boolean(place.deprecation) });
    }
  }
  return found;
}

/** Orderable candidates within their cap, in order of preference, and the full picture. */
function scan(types: Json[], config: Config): { candidates: Candidate[]; picture: Offer[] } {
  const candidates: Candidate[] = [];
  const picture: Offer[] = [];
  types.forEach((serverType, index) => {
    const { name, cap } = config.types[index] as TypeCap;
    const details = size(serverType) || undefined;
    for (const offer of offers(serverType, config.locations)) {
      const within = compareDecimal(offer.price, cap) <= 0;
      picture.push({
        type: name,
        location: offer.location,
        orderable: offer.orderable,
        price: offer.price,
        cap,
        within,
        specs: details,
      });
      if (offer.orderable && within) {
        candidates.push({
          type: name,
          architecture: field<string>(serverType, "architecture"),
          location: offer.location,
          price: offer.price,
        });
      }
    }
  });
  if (!picture.some((offer) => offer.within)) {
    throw new Stop(`every wanted type is above its price cap: ${pictureText(picture)}`);
  }
  return { candidates, picture };
}

export function pictureText(picture: Offer[]): string {
  return picture
    .map((offer) => {
      const above = offer.within ? "" : `(${money(offer.price)}>${offer.cap})`;
      return `${offer.type}@${offer.location}=${offer.orderable ? "yes" : "no"}${above}`;
    })
    .join(" ");
}

/** Cores, memory, disk and architecture of a server type, as far as the API describes them. */
export function size(serverType: unknown): string {
  const part = (key: string, unit: string): string => {
    const value = optional(serverType, key);
    return value === undefined ? "" : `${value}${unit}`;
  };
  const parts = [part("cores", " vCPU"), part("memory", " GB RAM"), part("disk", " GB disk"), part("architecture", "")];
  return parts.filter(Boolean).join(", ");
}

/** A type as a message names it: with its details when the setting asks for them. */
export function typeLabel(config: Config, type: unknown, details: string | undefined): string {
  return config.serverDetails && details ? `${type} (${details})` : String(type);
}

function offerLine(config: Config, offer: Offer, rest: string): string {
  const price = `${money(offer.price)} ${config.currency} per month net`;
  return `${typeLabel(config, offer.type, offer.specs)}@${offer.location}: ${price}, ${rest}`;
}

/** The message about wanted types in stock above their cap, or undefined when there is none. */
export function overCapMessage(config: Config, picture: Offer[], reminder = false): string | undefined {
  const above = picture.filter((offer) => offer.orderable && !offer.within);
  if (above.length === 0) return undefined;
  const again = config.overCapRemind
    ? ` A reminder follows every ${config.overCapRemind} h while it lasts.`
    : " Each offer is told once per Arm.";
  return [
    `Hetzner catcher: ${reminder ? "still " : ""}in stock, but above your price cap`,
    ...above.map((offer) => offerLine(config, offer, `cap ${offer.cap}`)),
    `Nothing was ordered and the catcher keeps waiting. To take it, disarm, raise the cap under Set up and arm again.${again}`,
  ].join("\n");
}

/** The message about offers that were in stock at the last poll and are gone now. */
export function goneMessage(config: Config, gone: Offer[]): string {
  return [
    "Hetzner catcher: no longer in stock",
    ...gone.map((offer) => offerLine(config, offer, offer.within ? "within your cap" : `above your cap ${offer.cap}`)),
    "The catcher keeps waiting.",
  ].join("\n");
}

function knownZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** How far the wall clock of `zone` is ahead of UTC at the instant `at`, in milliseconds. */
function zoneOffset(at: number, zone: string): number {
  const parts: Record<string, number> = {};
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  for (const part of format.formatToParts(at)) parts[part.type] = Number(part.value);
  const wall = Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wall - (at - (at % 1000));
}

/** The latest instant at or before `now` when the clock of `zone` showed `time` (`HH:MM`). */
export function lastOccurrence(now: number, time: string, zone: string): number {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const today = new Date(now + zoneOffset(now, zone));
  const on = (back: number): number => {
    const wall = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - back, hour, minute);
    // The offsets half a day before and after cover any change of daylight saving time that day.
    const candidates = [wall - zoneOffset(wall - 12 * 3_600_000, zone), wall - zoneOffset(wall + 12 * 3_600_000, zone)];
    const valid = candidates.filter((at) => at + zoneOffset(at, zone) === wall);
    // A time that occurs twice counts at its first occurrence; one skipped by the clock change, right after the gap.
    return valid.length ? Math.min(...valid) : Math.max(...candidates);
  };
  const latest = on(0);
  return latest <= now ? latest : on(1);
}

/** What the daily report needs to know about the run so far. */
export interface Progress {
  armedAt: number;
  now: number;
  polls: number;
  lastError?: string;
  picture?: Offer[];
}

/** The daily message while armed: still running, for how long, and what Hetzner offers now. */
export function dailyReportMessage(config: Config, progress: Progress): string {
  const hours = Math.floor((progress.now - progress.armedAt) / 3_600_000);
  const days = Math.floor(hours / 24);
  const since = days > 0 ? `${days} d ${hours % 24} h` : `${hours} h`;
  const described = new Map<string, string>();
  for (const offer of progress.picture ?? []) if (offer.specs) described.set(offer.type, offer.specs);
  const types =
    config.serverDetails && described.size
      ? [`Types: ${[...described].map(([type, details]) => `${type}: ${details}`).join("; ")}`]
      : [];
  return [
    "Hetzner catcher: daily report",
    `Still armed, for ${since}, ${progress.polls} polls. Nothing was ordered yet.`,
    `Now: ${progress.picture ? pictureText(progress.picture) : "no answer yet"}`,
    ...types,
    progress.lastError ? `Last poll failed: ${progress.lastError}` : "The last poll went through.",
    "Change its time or switch it off under Set up.",
  ].join("\n");
}

async function imageId(api: Hetzner, config: Config, architecture: string): Promise<unknown> {
  const answer = await api.call("GET", "/images", { name: config.image, architecture, type: "system" });
  const image = field<Json[]>(answer, "images")[0];
  if (!image) throw new Stop(`image ${config.image} for ${architecture} does not exist`);
  return field(image, "id");
}

// ---------------------------------------------------------------------------------------------
// Ordering

/**
 * Send orders in candidate order until one is accepted. Undefined when all are out of stock.
 *
 * `live` is asked right before every order: a poll that was running when the operator
 * disarmed must not order any more.
 */
async function order(
  deps: Deps,
  config: Config,
  candidates: Candidate[],
  live: () => boolean,
): Promise<Order | undefined> {
  const images = new Map<string, unknown>();
  for (const candidate of candidates) {
    if (!images.has(candidate.architecture)) {
      images.set(candidate.architecture, await imageId(deps.api, config, candidate.architecture));
    }
    const body: Json = {
      name: config.name,
      server_type: candidate.type,
      location: candidate.location,
      image: images.get(candidate.architecture),
      ssh_keys: config.sshKeys,
      labels: { [LABEL[0]]: LABEL[1] },
      start_after_create: true,
    };
    if (config.userData !== undefined) body.user_data = config.userData;
    if (!live()) {
      deps.log("disarmed during the poll: no order sent");
      return undefined;
    }
    let created: Json;
    try {
      created = await deps.api.call("POST", "/servers", undefined, body);
    } catch (error) {
      if (error instanceof ApiError && OUT_OF_STOCK.has(error.code)) {
        deps.log(`order ${candidate.type}@${candidate.location}: ${error.code}`);
        continue;
      }
      throw error;
    }
    return { server: field<Json>(created, "server"), action: optional(created, "action") as Json | undefined };
  }
  return undefined;
}

/**
 * A create action that is still being followed.
 *
 * Cloudflare allows a limited number of outgoing requests per invocation, so the action is not
 * awaited in a loop: every alarm takes one look and hands the rest to the next alarm.
 */
export interface Follow {
  id: string | number;
  status: string;
  code?: Scalar;
  /** Seconds waited so far, counted in steps of ACTION_STEP. */
  waited: number;
}

function identifier(action: Json): string | number {
  const id = scalar(field(action, "id"));
  if (id === undefined) throw new MalformedAnswer("id");
  return id;
}

function status(action: Json): string {
  const text = field(action, "status");
  if (typeof text !== "string") throw new MalformedAnswer("status");
  return text;
}

function follow(action: Json): Follow {
  return {
    id: identifier(action),
    status: status(action),
    code: scalar(optional(action.error, "code")),
    waited: 0,
  };
}

function pending(action: Follow): boolean {
  return action.status === "running" && action.waited < ACTION_TIMEOUT;
}

function actionText(action: Follow): string {
  if (action.status === "error") return `error (${action.code ?? "unknown"})`;
  return action.status === "running" ? "still running" : String(action.status);
}

/** One look at the action, ACTION_STEP seconds after the previous one: the rest, or the end. */
async function watch(deps: Deps, action: Follow): Promise<Follow | string> {
  const next: Follow = { ...action, waited: action.waited + ACTION_STEP };
  try {
    const seen = field<Json>(await deps.api.call("GET", `/actions/${action.id}`), "action");
    next.status = status(seen);
    next.code = scalar(optional(seen.error, "code"));
  } catch (error) {
    if (!(error instanceof Transient || error instanceof ApiError)) {
      return `unknown (unexpected ${errorName(error)})`;
    }
    deps.log(`action check failed: ${error.message}`);
  }
  return pending(next) ? next : actionText(next);
}

function actionMessage(name: string, server: Scalar, action: string): string {
  return `Hetzner catcher: ${name} (id ${server}) create action: ${action}`;
}

/** The result record of a server, read from the API's own description of it. */
export function describe(config: Config, server: Json): Result {
  const kind = optional(server, "server_type");
  const location = scalar(optional(optional(server, "location"), "name"));
  const network = optional(server, "public_net");
  let price = "unknown";
  const prices = optional(kind, "prices");
  for (const entry of Array.isArray(prices) ? prices : []) {
    const net = String(optional(optional(entry, "price_monthly"), "net"));
    if (optional(entry, "location") === location && DECIMAL.test(net)) price = money(net);
  }
  return {
    status: "bought",
    name: config.name,
    server_id: scalar(optional(server, "id")),
    server_type: scalar(optional(kind, "name")),
    location,
    ipv4: scalar(optional(optional(network, "ipv4"), "ip")),
    ipv6: scalar(optional(optional(network, "ipv6"), "ip")),
    price_monthly_net: price,
    currency: config.currency,
  };
}

/** A purchase, and its create action while that is still running. */
export interface Bought {
  result: Result;
  follow?: Follow;
}

export type Recorder = (result: Result) => Promise<void>;

/** Record how the create action ended and say so. */
async function settle(deps: Deps, config: Config, result: Result, action: string, record: Recorder): Promise<Result> {
  const settled: Result = { ...result, action };
  await record(settled);
  await deps.notifier.send(actionMessage(config.name, result.server_id, action));
  return settled;
}

/**
 * Report the purchase and record it; the create action is followed afterwards.
 *
 * The message goes out before the result is recorded: if the run dies in between, the next
 * one finds the labelled server, reports it again and records it. The other order would leave
 * a purchase that nobody was told about.
 */
async function complete(deps: Deps, config: Config, bought: Order, record: Recorder, closing: string): Promise<Bought> {
  const result = describe(config, bought.server);
  deps.log(`bought ${result.server_type}@${result.location} id=${result.server_id}`);
  const told = await deps.notifier.send(
    `Hetzner catcher: bought ${config.name}\n` +
      `type ${typeLabel(config, result.server_type, size(optional(bought.server, "server_type")))}, ` +
      `location ${result.location}, id ${result.server_id}\n` +
      `IPv4 ${result.ipv4}, IPv6 ${result.ipv6}\n` +
      `${result.price_monthly_net} ${config.currency} per month net, plus Primary IPv4\n` +
      closing,
  );
  if (!told) deps.log("the purchase message was NOT delivered");
  await record(result);
  if (!bought.action) {
    const untracked = `not tracked, the order answer was lost; server status ${optional(bought.server, "status")}`;
    return { result: await settle(deps, config, result, untracked, record) };
  }
  const action = follow(bought.action);
  if (pending(action)) return { result, follow: action };
  return { result: await settle(deps, config, result, actionText(action), record) };
}

/** The next look at the create action of a purchase. */
export async function followAction(
  deps: Deps,
  config: Config,
  result: Result,
  action: Follow,
  record: Recorder,
): Promise<Bought> {
  const seen = await watch(deps, action);
  if (typeof seen !== "string") return { result, follow: seen };
  return { result: await settle(deps, config, result, seen, record) };
}

// ---------------------------------------------------------------------------------------------
// Checks

interface Checks {
  lines: string[];
  problems: string[];
}

function checker(): Checks & { check: (label: string, passed: boolean) => void } {
  const lines: string[] = [];
  const problems: string[] = [];
  return {
    lines,
    problems,
    check(label, passed) {
      lines.push(`${passed ? "ok  " : "FAIL"} ${label}`);
      if (!passed) problems.push(label);
    },
  };
}

/** Read-only checks that the configuration can lead to an order in this project. */
async function verify(deps: Deps, config: Config): Promise<Checks> {
  const { api } = deps;
  const { lines, problems, check } = checker();
  const currency = optional(optional(await api.call("GET", "/pricing"), "pricing"), "currency");
  check(`account currency is ${config.currency}`, currency === config.currency);
  if (config.projectMarker === undefined) {
    lines.push("     project not verified: no project marker configured");
  } else {
    check(
      `token belongs to the project that holds ${config.projectMarker}`,
      Boolean(await findServer(api, config.projectMarker)),
    );
  }
  for (const key of config.sshKeys) {
    const found = field<Json[]>(await api.call("GET", "/ssh_keys", { name: key }), "ssh_keys");
    check(`SSH key ${key} exists`, found.length > 0);
  }
  const all = await listTypes(api);
  const architectures = new Set<string>();
  const matched = new Set<string>();
  let affordable = false;
  for (const { name, cap } of config.types) {
    const serverType = all.find((entry) => entry.name === name);
    check(`server type ${name} exists`, Boolean(serverType));
    if (!serverType) continue;
    const found = offers(serverType, config.locations);
    check(`${name} is carried in a wanted location`, found.length > 0);
    for (const offer of found) {
      matched.add(offer.location);
      lines.push(
        `     ${name}@${offer.location}: orderable=${offer.orderable ? "yes" : "no"} ` +
          `${money(offer.price)} ${config.currency} net (cap ${cap})`,
      );
    }
    if (found.some((offer) => compareDecimal(offer.price, cap) <= 0)) affordable = true;
    architectures.add(field<string>(serverType, "architecture"));
  }
  // One type above its cap is only never ordered. All of them above their caps is the end.
  check("a wanted type is within its price cap", affordable);
  for (const location of config.locations) {
    check(`location ${location} carries a wanted type`, matched.has(location));
  }
  for (const architecture of architectures) {
    let resolved = true;
    try {
      await imageId(api, config, architecture);
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      resolved = false;
    }
    check(`image ${config.image} exists for ${architecture}`, resolved);
  }
  return { lines, problems };
}

/** Read-only checks against the real project, plus one test message through the chosen channel. */
export async function preflight(deps: Deps, config: Config): Promise<Report> {
  const lines: string[] = [];
  let passed = false;
  try {
    const taken = await findServer(deps.api, config.name);
    lines.push(`${taken ? "FAIL" : "ok  "} no server named ${config.name} yet`);
    const checks = await verify(deps, config);
    lines.push(...checks.lines);
    const delivered = await deps.notifier.send("Hetzner catcher preflight: notifications work.");
    lines.push(
      deps.notifier.channel === "none"
        ? "     notifications are off: nothing is sent, watch the status page"
        : `${delivered ? "ok  " : "FAIL"} test message delivered by ${deps.notifier.channel}`,
    );
    passed = !taken && checks.problems.length === 0 && delivered;
  } catch (error) {
    const known = error instanceof Stop || error instanceof ApiError || error instanceof Transient;
    lines.push(`FAIL ${known ? error.message : `unexpected ${errorName(error)}`}`);
  }
  for (const line of lines) deps.log(line);
  return { passed, lines };
}

/** The checks before the first poll, and the message that proves the only channel. */
async function arm(deps: Deps, config: Config): Promise<void> {
  const { lines, problems } = await verify(deps, config);
  for (const line of lines) deps.log(line);
  if (problems.length) throw new Stop(`checks failed: ${problems.join("; ")}`);
  const caps = config.types.map((entry) => `${entry.name} up to ${entry.cap}`).join(", ");
  const delivered = await deps.notifier.send(
    `Hetzner catcher armed: watching for ${config.name}\n` +
      `${caps} ${config.currency} per month net\n` +
      `in ${config.locations.join(", ")}, every ${config.interval} s`,
  );
  if (!delivered) throw new Stop(`the armed message could not be delivered by ${deps.notifier.channel}`);
  deps.log("armed");
}

// ---------------------------------------------------------------------------------------------
// One poll

export type Outcome =
  | { kind: "waiting"; picture: Offer[] }
  | ({ kind: "bought" } & Bought)
  | { kind: "stopped"; reason: string }
  | { kind: "retry"; error: string };

export interface Hooks {
  /** The start checks already passed for this exact configuration. */
  verified: boolean;
  markVerified: () => Promise<void>;
  /** Persist a purchase. Called before the create action is followed, and again when it ended. */
  record: Recorder;
  /** Still armed, and by the same Arm as when this poll began. Asked right before every order. */
  live: () => boolean;
}

/**
 * Before stopping on an error: if the catcher's own server exists after all, report the purchase.
 *
 * An order can be accepted and still end in an error here, for example when its answer is
 * malformed. Stopping with "no order" would then be wrong.
 */
async function recover(deps: Deps, config: Config, record: Recorder): Promise<Bought | undefined> {
  try {
    const existing = await findServer(deps.api, config.name);
    if (existing && isOurs(existing)) return await complete(deps, config, { server: existing }, record, CLOSING);
  } catch (error) {
    deps.log(`lookup after the error failed: ${errorName(error)}`);
  }
  return undefined;
}

/** One poll: look for the server, check once, read the stock, order when possible. */
export async function step(deps: Deps, config: Config, hooks: Hooks): Promise<Outcome> {
  let recorded: Result | undefined;
  const record: Recorder = async (result) => {
    recorded = { ...result };
    await hooks.record(recorded);
  };
  try {
    const existing = await findServer(deps.api, config.name);
    if (existing) {
      if (!isOurs(existing)) {
        throw new Stop(`a server named ${config.name} already exists and is not the catcher's; no order sent`);
      }
      // An earlier order succeeded but its answer or its record was lost.
      return { kind: "bought", ...(await complete(deps, config, { server: existing }, record, CLOSING)) };
    }
    if (!hooks.verified) {
      await arm(deps, config);
      await hooks.markVerified();
    }
    const { candidates, picture } = scan(wanted(await listTypes(deps.api), config), config);
    const bought = await order(deps, config, candidates, hooks.live);
    if (bought) return { kind: "bought", ...(await complete(deps, config, bought, record, CLOSING)) };
    return { kind: "waiting", picture };
  } catch (error) {
    if (error instanceof Transient && !recorded) {
      deps.log(`poll failed, retrying: ${error.message}`);
      return { kind: "retry", error: error.message };
    }
    const refused = error instanceof Stop || error instanceof ApiError;
    // Only the class name: the text of an unexpected error may carry a URL or a header.
    const reason = refused ? error.message : `unexpected ${errorName(error)}`;
    deps.log(`stopped: ${reason}`);
    if (!recorded) {
      const found = await recover(deps, config, record);
      if (found) return { kind: "bought", ...found };
    }
    await deps.notifier.send(
      refused && !recorded
        ? `Hetzner catcher stopped without an order: ${reason}`
        : `Hetzner catcher stopped: ${reason}. Check the Hetzner console: ` +
            `if ${config.name} exists there, it was ordered.`,
    );
    return recorded ? { kind: "bought", result: recorded } : { kind: "stopped", reason };
  }
}

// ---------------------------------------------------------------------------------------------
// Rehearsal

/** The cheapest orderable type that looks like a wanted one and costs no more than any cap. */
function cheapest(all: Json[], config: Config): Candidate {
  const architectures = new Set(wanted(all, config).map((entry) => field<string>(entry, "architecture")));
  const cap = config.types
    .map((entry) => entry.cap)
    .reduce((low, next) => (compareDecimal(next, low) < 0 ? next : low));
  let best: Candidate | undefined;
  for (const serverType of all) {
    const architecture = field<string>(serverType, "architecture");
    if (serverType.deprecation || !architectures.has(architecture)) continue;
    for (const offer of offers(serverType, config.locations)) {
      const cheaper = !best || compareDecimal(offer.price, best.price) < 0;
      if (offer.orderable && !offer.deprecated && compareDecimal(offer.price, cap) <= 0 && cheaper) {
        best = { type: field<string>(serverType, "name"), architecture, location: offer.location, price: offer.price };
      }
    }
  }
  if (!best) throw new Stop(`no orderable type at or below ${cap} ${config.currency}`);
  return best;
}

/**
 * The rehearsal between two alarms: order, follow the create action, delete, report.
 *
 * It runs in stages for the same reason the create action is followed in steps. A stage that
 * is delivered twice does no harm: the order stage adopts a labelled rehearsal server instead
 * of ordering a second one, and the cleanup deletes whatever carries the label.
 */
export type Job =
  | { stage: "order"; lines: string[] }
  | { stage: "follow"; lines: string[]; server: Scalar; action: Follow }
  | {
      stage: "cleanup";
      lines: string[];
      action: string;
      failure?: string;
      attempt: number;
      empty: number;
      left: (string | number)[];
    };

export type Advance = { job: Job; wait: number } | { report: Report };

export function newRehearsal(): Job {
  return { stage: "order", lines: [] };
}

function cleanup(lines: string[], action: string, failure?: string): Advance {
  return { job: { stage: "cleanup", lines, action, failure, attempt: 0, empty: 0, left: ["unknown"] }, wait: 0 };
}

/** Order the cheapest matching type through the real order path. */
async function rehearsalOrder(deps: Deps, config: Config, lines: string[]): Promise<Advance> {
  try {
    const pick = cheapest(await listTypes(deps.api), config);
    lines.push(`rehearsal with ${pick.type}@${pick.location}, ${money(pick.price)} ${config.currency} per month net`);
    deps.log(lines[lines.length - 1] as string);
    const trial: Config = { ...config, name: REHEARSAL_NAME };
    const existing = await findServer(deps.api, REHEARSAL_NAME);
    if (existing && !isOurs(existing)) {
      throw new Stop(`a server named ${REHEARSAL_NAME} already exists and is not the catcher's; no order sent`);
    }
    const bought = existing ? { server: existing } : await order(deps, trial, [pick], () => true);
    if (!bought) return cleanup(lines, "no order");
    const done = await complete(deps, trial, bought, async () => {}, REHEARSAL_CLOSING);
    if (done.follow) {
      return {
        job: { stage: "follow", lines, server: done.result.server_id, action: done.follow },
        wait: ACTION_STEP,
      };
    }
    return cleanup(lines, done.result.action as string);
  } catch (error) {
    // Whatever happened, an order may have gone through: the cleanup looks for the server.
    const known = error instanceof Stop || error instanceof ApiError || error instanceof Transient;
    return cleanup(lines, "unknown", known ? error.message : `unexpected ${errorName(error)}`);
  }
}

/**
 * One attempt to delete every labelled rehearsal server.
 *
 * One empty listing is not enough: after a lost order answer the server can appear a few
 * seconds later. Only three empty listings in a row, CLEANUP_STEP seconds apart, count as gone.
 */
async function rehearsalCleanup(deps: Deps, job: Extract<Job, { stage: "cleanup" }>): Promise<Advance> {
  const next = { ...job, attempt: job.attempt + 1 };
  try {
    const answer = await deps.api.call("GET", "/servers", {
      name: REHEARSAL_NAME,
      label_selector: LABEL.join("="),
    });
    // The API was asked for the label; a server without it is still never deleted.
    const ours = field<Json[]>(answer, "servers").filter((server) => server.name === REHEARSAL_NAME && isOurs(server));
    next.left = ours.map((server) => scalar(server.id) ?? "unknown");
    next.empty = next.left.length ? 0 : next.empty + 1;
    for (const identifier of next.left) await deps.api.call("DELETE", `/servers/${identifier}`);
  } catch (error) {
    next.empty = 0;
    const known = error instanceof Transient || error instanceof ApiError;
    deps.log(`rehearsal cleanup attempt ${next.attempt} failed: ${known ? error.message : errorName(error)}`);
  }
  if (next.empty < CLEANUP_EMPTY && next.attempt < CLEANUP_ATTEMPTS) return { job: next, wait: CLEANUP_STEP };

  const left = next.empty === CLEANUP_EMPTY ? [] : next.left.length ? next.left : ["unknown"];
  const lines = [...job.lines];
  if (left.length) {
    lines.push(`FAIL rehearsal server not deleted, ids: ${left.join(", ")}`);
    await deps.notifier.send(
      `Hetzner catcher rehearsal: ${REHEARSAL_NAME} could NOT be deleted (ids ${left.join(", ")}). ` +
        "Delete it by hand in the Hetzner console; it is billed while it exists.",
    );
  }
  if (job.failure) lines.push(`FAIL ${job.failure}`);
  lines.push(`order: ${job.action}; rehearsal server deleted: ${left.length ? "no" : "yes"}`);
  for (const line of lines.slice(job.lines.length)) deps.log(line);
  const passed = !left.length && job.action === "success" && !job.failure;
  await deps.notifier.send(
    `Hetzner catcher rehearsal ${passed ? "passed" : "FAILED"}: order ${job.action}, ` +
      `server ${left.length ? "NOT deleted" : "deleted"}.${job.failure ? ` Reason: ${job.failure}.` : ""}`,
  );
  return { report: { passed, lines } };
}

/** The work of one alarm during a rehearsal: what is left, or the report. */
export async function advanceRehearsal(deps: Deps, config: Config, job: Job): Promise<Advance> {
  if (job.stage === "order") return rehearsalOrder(deps, config, [...job.lines]);
  if (job.stage === "cleanup") return rehearsalCleanup(deps, job);
  const seen = await watch(deps, job.action);
  if (typeof seen !== "string") return { job: { ...job, action: seen }, wait: ACTION_STEP };
  await deps.notifier.send(actionMessage(REHEARSAL_NAME, job.server, seen));
  return cleanup(job.lines, seen);
}
