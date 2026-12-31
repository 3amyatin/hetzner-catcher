/**
 * The setup in the browser: what is read from the Hetzner project for the form, and how a
 * posted form becomes the stored settings. It only reads from Hetzner, and it decides nothing:
 * `loadConfig` alone says whether the stored settings are usable.
 */

import {
  compareDecimal,
  type Hetzner,
  type Json,
  listAll,
  money,
  PREFIX,
  size,
  TELEGRAM,
  type Transport,
} from "./catcher";
import type { Key } from "./i18n";

/** The stored settings: `HETZNER_CATCHER_*` names with text values, as `loadConfig` reads them. */
export type Settings = Record<string, string>;

/** A posted form: every field with all its values. */
export type Form = Record<string, string[]>;

/** Settings that no page ever shows. A page only says that they are set. */
export const SECRETS = [
  "HCLOUD_TOKEN",
  "TELEGRAM_BOT_TOKEN",
  "NTFY_URL",
  "NTFY_TOKEN",
  "PUSHOVER_TOKEN",
  "PUSHOVER_USER",
  "EMAIL_API_TOKEN",
  "USER_DATA",
];

export const LINKS = {
  token: "https://docs.hetzner.com/cloud/api/getting-started/generating-api-token/",
  console: "https://console.hetzner.com/projects",
  sshKeys: "https://docs.hetzner.com/cloud/servers/getting-started/connecting-to-the-server/",
  userData: "https://cloudinit.readthedocs.io/en/latest/reference/examples.html",
  bot: "https://core.telegram.org/bots/features#botfather",
  ntfy: "https://docs.ntfy.sh/subscribe/phone/",
  pushoverApp: "https://pushover.net/apps/build",
  pushoverUser: "https://pushover.net/",
  email: "https://developers.cloudflare.com/email-service/get-started/send-emails/",
  types: "https://docs.hetzner.com/cloud/servers/overview/",
  locations: "https://docs.hetzner.com/cloud/general/locations/",
};

/** One listing may take this many requests; five listings stay within 25. */
export const LIST_PAGES = 5;

export interface Kind {
  name: string;
  size: string;
  /** Highest net monthly price over the locations, as the API states it. */
  price: string;
  locations: string[];
  inStock: boolean;
}

/** A location with what a person knows it by. */
export interface Place {
  name: string;
  city: string;
  country: string;
  /** Hetzner's network zone, such as eu-central. */
  zone: string;
}

/** What the form offers to choose from. */
export interface Project {
  kinds: Kind[];
  locations: string[];
  /** The same locations with city, country and zone, in the same order. */
  places: Place[];
  images: string[];
  sshKeys: string[];
  servers: string[];
}

const text = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value) : "");

const names = (entries: Json[]): string[] =>
  entries.map((entry) => entry.name).filter((name): name is string => typeof name === "string");

/** The price as a cap: rounded up to whole cents, never below the price. */
export function capFor(price: string): string {
  const rounded = money(price);
  if (compareDecimal(rounded, price) >= 0) return rounded;
  const cents = BigInt(rounded.replace(".", "")) + 1n;
  const text = cents.toString().padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

/** The server types that can still be ordered, cheapest first. */
export function kinds(all: Json[]): Kind[] {
  const found: Kind[] = [];
  for (const entry of all) {
    if (entry.deprecation) continue;
    const prices = (Array.isArray(entry.prices) ? entry.prices : []) as Json[];
    const carried = (Array.isArray(entry.locations) ? entry.locations : []) as Json[];
    let price = "0";
    for (const offer of prices) {
      const net = String((offer.price_monthly as Json | undefined)?.net ?? "0");
      if (/^\d+(\.\d+)?$/.test(net) && compareDecimal(net, price) > 0) price = net;
    }
    found.push({
      name: String(entry.name),
      size: size(entry),
      price,
      locations: names(carried),
      inStock: carried.some((place) => place.available === true),
    });
  }
  return found.sort((left, right) => compareDecimal(left.price, right.price));
}

/** Everything the form lists, in five listings. A project too large for them is an error, not a partial list. */
export async function readProject(api: Hetzner): Promise<Project> {
  const found = kinds(await listAll(api, "/server_types", "server_types", {}, LIST_PAGES));
  const sshKeys = names(await listAll(api, "/ssh_keys", "ssh_keys", {}, LIST_PAGES));
  const servers = names(await listAll(api, "/servers", "servers", {}, LIST_PAGES));
  const images = names(await listAll(api, "/images", "images", { type: "system", status: "available" }, LIST_PAGES));
  const described = await listAll(api, "/locations", "locations", {}, LIST_PAGES);
  const locations = [...new Set(found.flatMap((kind) => kind.locations))];
  const places = locations.map((name): Place => {
    const place = described.find((entry) => entry.name === name);
    return { name, city: text(place?.city), country: text(place?.country), zone: text(place?.network_zone) };
  });
  return {
    kinds: found,
    locations,
    places,
    images: [...new Set(images)].sort(),
    sshKeys,
    servers,
  };
}

/** One type in one location, as the server list shows it. */
export interface Row {
  type: string;
  architecture: string;
  /** shared or dedicated */
  cpu: string;
  cores: number;
  memory: number;
  disk: number;
  /** local or network */
  storage: string;
  /** Included traffic in TB, or 0 when Hetzner does not say. */
  traffic: number;
  monthly: string;
  hourly: string;
  location: string;
  city: string;
  country: string;
  orderable: boolean;
  deprecated: boolean;
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** One row per type and location that has a price, from the listings of types and locations. */
export function offers(types: Json[], places: Json[]): Row[] {
  const where = new Map(places.map((place) => [text(place.name), place]));
  const rows: Row[] = [];
  for (const entry of types) {
    const carried = (Array.isArray(entry.locations) ? entry.locations : []) as Json[];
    const prices = (Array.isArray(entry.prices) ? entry.prices : []) as Json[];
    for (const offer of prices) {
      const location = text(offer.location);
      const place = carried.find((item) => item.name === location);
      const city = where.get(location);
      rows.push({
        type: text(entry.name),
        architecture: text(entry.architecture),
        cpu: text(entry.cpu_type),
        cores: count(entry.cores),
        memory: count(entry.memory),
        disk: count(entry.disk),
        storage: text(entry.storage_type),
        traffic: Math.round(count(Number(offer.included_traffic)) / 1e12),
        monthly: text((offer.price_monthly as Json | undefined)?.net) || "0",
        hourly: text((offer.price_hourly as Json | undefined)?.net) || "0",
        location,
        city: text(city?.city),
        country: text(city?.country),
        orderable: place?.available === true,
        deprecated: Boolean(entry.deprecation) || Boolean(place?.deprecation),
      });
    }
  }
  return rows;
}

/** The name proposed for the next purchase: one higher at the end, or "-2" appended. */
export function nextName(name: string): string {
  const match = /^(.*?)(\d+)$/.exec(name);
  if (!match) return `${name}-2`;
  const [, stem, digits] = match as unknown as [string, string, string];
  return `${stem}${String(Number(digits) + 1).padStart(digits.length, "0")}`;
}

/** The chat of the latest message the bot received, or undefined when there is none to be read. */
export async function telegramChat(transport: Transport, botToken: string): Promise<string | undefined> {
  try {
    const reply = await transport("GET", `${TELEGRAM}/bot${botToken}/getUpdates`, {});
    const updates = (JSON.parse(reply.body) as Json).result;
    // Other updates, such as a post in a channel, are not somebody writing to the bot.
    const messages = (Array.isArray(updates) ? updates : []).map((update: Json) => update?.message as Json | undefined);
    const id = (messages.findLast(Boolean)?.chat as Json | undefined)?.id;
    return typeof id === "number" ? String(id) : undefined;
  } catch {
    // Why it could not be read does not matter: the chat id can be typed instead.
    return undefined;
  }
}

const one = (form: Form, field: string): string => (form[field]?.[0] ?? "").trim();

/** The names behind the fields `prefix:name` that carry a rank, lowest rank first. */
export function ranked(form: Form, prefix: string): string[] {
  return Object.keys(form)
    .filter((field) => field.startsWith(`${prefix}:`) && one(form, field) !== "")
    .map((field) => ({ name: field.slice(prefix.length + 1), rank: Number(one(form, field)) }))
    .sort((left, right) => (Number.isNaN(left.rank) ? 1 : Number.isNaN(right.rank) ? -1 : left.rank - right.rank))
    .map((entry) => entry.name);
}

const PLAIN = ["TELEGRAM_CHAT_ID", "EMAIL_ACCOUNT_ID", "EMAIL_FROM", "EMAIL_TO"];
const TYPED_SECRETS = [
  "TELEGRAM_BOT_TOKEN",
  "NTFY_URL",
  "NTFY_TOKEN",
  "PUSHOVER_TOKEN",
  "PUSHOVER_USER",
  "EMAIL_API_TOKEN",
  "USER_DATA",
];

/**
 * The stored settings after this form. The token and the currency come from the token step and
 * are kept. A secret field left empty keeps what is stored; its "remove" box drops it.
 */
export function toRecord(form: Form, stored: Settings): Settings {
  const next: Settings = {};
  const keep = (setting: string): void => {
    const value = stored[PREFIX + setting];
    if (value !== undefined) next[PREFIX + setting] = value;
  };
  const put = (setting: string, value: string): void => {
    if (value !== "") next[PREFIX + setting] = value;
  };
  keep("HCLOUD_TOKEN");
  keep("CURRENCY");
  put("NAME", one(form, "name"));
  put(
    "TYPES",
    ranked(form, "type")
      .map((name) => `${name}=${one(form, `cap:${name}`)}`)
      .join(","),
  );
  put("LOCATIONS", ranked(form, "location").join(","));
  put("IMAGE", one(form, "image"));
  put("SSH_KEYS", (form.key ?? []).join(","));
  put("PROJECT_MARKER", one(form, "marker"));
  put("INTERVAL", one(form, "interval"));
  // An unticked box posts nothing, and nothing stored means on.
  put("DAILY_REPORT", one(form, "daily_report") === "on" ? "" : "off");
  put("REPORT_TIME", one(form, "report_time"));
  // The full list behind "another zone" wins over the proposed zones, because it was opened on purpose.
  put("TIME_ZONE", one(form, "time_zone_other") || one(form, "time_zone"));
  put("SERVER_DETAILS", one(form, "server_details") === "on" ? "" : "off");
  put("OVERCAP_REMIND", one(form, "overcap_remind"));
  put("NOTIFY", one(form, "notify"));
  for (const setting of PLAIN) put(setting, one(form, setting.toLowerCase()));
  for (const setting of TYPED_SECRETS) {
    const field = setting.toLowerCase();
    if (one(form, `remove:${field}`) === "yes") continue;
    // A browser posts the line ends of a text area as CRLF; cloud-init wants LF.
    const typed = setting === "USER_DATA" ? (form[field]?.[0] ?? "").replace(/\r\n?/g, "\n") : one(form, field);
    if (typed.trim() === "") keep(setting);
    else next[PREFIX + setting] = typed;
  }
  return next;
}

/** The steps of the wizard that save settings, and the settings each one owns. */
export type Step = 2 | 4 | 5 | 6;

export const NOTIFY_SETTINGS = [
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
];

export const STEP_SETTINGS: Record<Step, string[]> = {
  2: ["TYPES", "LOCATIONS"],
  4: ["NAME", "IMAGE", "SSH_KEYS", "PROJECT_MARKER"],
  5: NOTIFY_SETTINGS,
  6: ["INTERVAL", "DAILY_REPORT", "REPORT_TIME", "TIME_ZONE", "SERVER_DETAILS", "OVERCAP_REMIND", "USER_DATA"],
};

/** The stored record with only `settings` taken from `posted`: a setting it does not have is removed. */
export function only(stored: Settings, posted: Settings, settings: string[]): Settings {
  const next: Settings = { ...stored };
  for (const setting of settings) {
    const key = PREFIX + setting;
    if (posted[key] === undefined) delete next[key];
    else next[key] = posted[key];
  }
  return next;
}

/**
 * The favourite locations after one press of a button: `up:fsn1`, `down:fsn1`, `remove:fsn1`
 * or `add:fsn1`. A move past either end, or of a name not in the list, changes nothing.
 */
export function reorder(order: string[], press: string, known: string[]): string[] {
  const [verb = "", name = ""] = press.split(":");
  const next = [...order];
  const at = next.indexOf(name);
  if (verb === "add" && at < 0 && known.includes(name)) next.push(name);
  if (verb === "remove" && at >= 0) next.splice(at, 1);
  if ((verb === "up" && at > 0) || (verb === "down" && at >= 0 && at < next.length - 1)) {
    const other = verb === "up" ? at - 1 : at + 1;
    [next[at], next[other]] = [next[other] as string, next[at] as string];
  }
  return next;
}

/**
 * What to catch after one press of a button of its editor, `type:up:cx43` or `location:add:fsn1`,
 * without saving it: the types with their limits as typed, and the locations. A type added by
 * the press starts at today's price.
 */
export function draftCatch(form: Form, project: Project): { TYPES?: string; LOCATIONS?: string } {
  const [list = "", verb = "", name = ""] = (form.press?.[0] ?? "").split(":");
  let types = ranked(form, "type");
  let places = ranked(form, "location");
  const known = project.kinds.map((kind) => kind.name);
  if (list === "type") types = reorder(types, `${verb}:${name}`, known);
  if (list === "location") places = reorder(places, `${verb}:${name}`, project.locations);
  const cap = (type: string): string => {
    const typed = form[`cap:${type}`]?.[0];
    if (typed !== undefined) return typed.trim();
    // Only a press adds a type without a limit field, and it adds only types that are offered.
    const kind = project.kinds.find((entry) => entry.name === type);
    return kind ? capFor(kind.price) : "";
  };
  const draft: { TYPES?: string; LOCATIONS?: string } = {};
  if (types.length) draft.TYPES = types.map((type) => `${type}=${cap(type)}`).join(",");
  if (places.length) draft.LOCATIONS = places.join(",");
  return draft;
}

/** The newest Ubuntu release with long-term support among the images, if there is one. */
export function recommendedImage(images: string[]): string | undefined {
  const lts = images
    .map((name) => /^ubuntu-(\d{2})\.04$/.exec(name))
    .filter((match): match is RegExpExecArray => match !== null && Number(match[1]) % 2 === 0)
    .sort((left, right) => Number(right[1]) - Number(left[1]));
  return lts[0]?.[0];
}

/** The time zone of each Hetzner location, proposed for the daily report; an unknown location proposes none. */
export const ZONES: Record<string, string> = {
  fsn1: "Europe/Berlin",
  nbg1: "Europe/Berlin",
  hel1: "Europe/Helsinki",
  ash: "America/New_York",
  hil: "America/Los_Angeles",
  sin: "Asia/Singapore",
};

/** The network zones that suit a browser in this time zone, nearest first. */
export function zonesFor(timeZone: string | undefined): string[] {
  const region = (timeZone ?? "").split("/")[0];
  if (region === "Europe" || region === "Africa") return ["eu-central"];
  if (region === "America") return ["us-east", "us-west"];
  if (region === "Asia" || region === "Australia" || region === "Pacific") return ["ap-southeast"];
  return [];
}

/** A sentence for every setting that a page can name in words, and the field it is in. */
const WORDS: Record<string, { missing: Key; wrong: Key }> = {
  HCLOUD_TOKEN: {
    missing: "Enter the API token of your Hetzner project.",
    wrong: "Enter the API token of your Hetzner project.",
  },
  CURRENCY: {
    missing: "Enter the API token of your Hetzner project.",
    wrong: "Enter the API token of your Hetzner project.",
  },
  TYPES: { missing: "Choose at least one server type.", wrong: "Every type needs a limit: a price like 4.99." },
  LOCATIONS: { missing: "Choose at least one location.", wrong: "Choose at least one location." },
  NAME: { missing: "Give the new server a name.", wrong: "The name must be a lowercase hostname, like web-2." },
  IMAGE: { missing: "Choose a system for the new server.", wrong: "Choose a system for the new server." },
  SSH_KEYS: { missing: "Choose at least one SSH key.", wrong: "Choose at most a few different SSH keys." },
  PROJECT_MARKER: {
    missing: "The existing server must differ from the name of the new one.",
    wrong: "The existing server must differ from the name of the new one.",
  },
  NOTIFY: { missing: "Choose how you are told.", wrong: "Choose how you are told." },
  TELEGRAM_BOT_TOKEN: {
    missing: "Telegram needs the token of your bot.",
    wrong: "The token of your bot has spaces in it.",
  },
  TELEGRAM_CHAT_ID: { missing: "Telegram needs a chat id.", wrong: "The chat id is a number, or @channelname." },
  NTFY_URL: {
    missing: "ntfy needs the address of your topic.",
    wrong: "The topic address is an https address of one topic.",
  },
  NTFY_TOKEN: { missing: "The access token has spaces in it.", wrong: "The access token has spaces in it." },
  PUSHOVER_TOKEN: {
    missing: "Pushover needs the API token of your application.",
    wrong: "The Pushover token and user key are 30 letters and digits each.",
  },
  PUSHOVER_USER: {
    missing: "Pushover needs your user key.",
    wrong: "The Pushover token and user key are 30 letters and digits each.",
  },
  EMAIL_API_TOKEN: {
    missing: "E-mail needs a Cloudflare API token.",
    wrong: "The Cloudflare API token has spaces in it.",
  },
  EMAIL_ACCOUNT_ID: {
    missing: "E-mail needs your Cloudflare account id.",
    wrong: "The Cloudflare account id is 32 letters and digits.",
  },
  EMAIL_FROM: { missing: "E-mail needs a sender address.", wrong: "An e-mail address is not valid." },
  EMAIL_TO: { missing: "E-mail needs your address.", wrong: "An e-mail address is not valid." },
};

/** What the checks and reports step says about any of its settings. */
const CHECKS_WRONG: Key = "A value under Checks and reports is not valid: open it to see which.";

/**
 * The validator's problems in words a person can act on, without a setting name, each once.
 * `only` keeps the problems of these settings; without it every problem is said.
 */
export function explain(errors: string[], only?: string[]): Key[] {
  const said = new Set<Key>();
  for (const error of errors) {
    if (!error.startsWith(PREFIX) || error.includes(" is still set on the Worker")) {
      if (!only)
        said.add("An old setting is still set on the Worker: Technical details on the Catcher page say which.");
      continue;
    }
    const [setting = ""] = error.slice(PREFIX.length).split(" ");
    if (only && !only.includes(setting)) continue;
    if (setting === "TYPES" && error.includes("combinations")) {
      said.add("Too many types times locations for one check: remove some types or locations.");
      continue;
    }
    const words = WORDS[setting];
    if (words) said.add(error.endsWith(" is missing") ? words.missing : words.wrong);
    else said.add(CHECKS_WRONG);
  }
  return [...said];
}
