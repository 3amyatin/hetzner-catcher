/**
 * The setup wizard: asks a few questions and reads every choice it can from the Hetzner
 * project itself, so that nobody has to look up type names, key names or a chat id.
 *
 * It only reads. The terminal and the HTTP transport are arguments; `scripts/setup.mjs`
 * connects them to the real ones and writes the result to `.env`.
 */

import {
  ADMIN_KEY_LENGTH,
  ApiError,
  compareDecimal,
  type Fetch,
  Hetzner,
  httpSend,
  type Json,
  listTypes,
  loadConfig,
  money,
  PREFIX,
  TELEGRAM,
  Transient,
} from "./catcher.ts";

export interface Terminal {
  say(line: string): void;
  /** `secret` asks without showing what is typed; an empty answer gives `fallback`. */
  ask(question: string, options?: { secret?: boolean; fallback?: string }): Promise<string>;
}

/** Settings without the prefix, as the wizard collects them. */
export type Answers = Record<string, string>;

const LINKS = {
  token: "https://docs.hetzner.com/cloud/api/getting-started/generating-api-token/",
  sshKeys: "https://docs.hetzner.com/cloud/servers/getting-started/connecting-to-the-server/",
  bot: "https://core.telegram.org/bots/features#botfather",
  ntfy: "https://docs.ntfy.sh/subscribe/phone/",
  email: "https://developers.cloudflare.com/email-service/get-started/send-emails/",
};

const names = (entries: unknown): string[] =>
  (Array.isArray(entries) ? entries : []).map((entry) => String((entry as Json).name));

/** The price as a cap: rounded up to whole cents, never below the price. */
function capFor(price: string): string {
  const rounded = money(price);
  if (compareDecimal(rounded, price) >= 0) return rounded;
  const cents = BigInt(rounded.replace(".", "")) + 1n;
  const text = cents.toString().padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

interface Kind {
  name: string;
  size: string;
  /** Highest net monthly price over the locations, as the API states it. */
  price: string;
  locations: string[];
  inStock: boolean;
}

function kinds(all: Json[]): Kind[] {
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
    const size = [
      entry.cores === undefined ? "" : `${entry.cores} vCPU`,
      entry.memory === undefined ? "" : `${entry.memory} GB RAM`,
      entry.disk === undefined ? "" : `${entry.disk} GB disk`,
      String(entry.architecture ?? ""),
    ];
    found.push({
      name: String(entry.name),
      size: size.filter(Boolean).join(", "),
      price,
      locations: names(carried),
      inStock: carried.some((place) => place.available === true),
    });
  }
  return found.sort((left, right) => compareDecimal(left.price, right.price));
}

async function telegramChat(terminal: Terminal, fetcher: Fetch, botToken: string): Promise<string> {
  await terminal.ask("Send any message to your bot in Telegram now, then press Enter here");
  try {
    const reply = await httpSend(fetcher)("GET", `${TELEGRAM}/bot${botToken}/getUpdates`, {}, undefined);
    const updates = (JSON.parse(reply.body) as Json).result;
    const chat = ((Array.isArray(updates) ? updates.at(-1) : undefined) as Json | undefined)?.message as
      | Json
      | undefined;
    const id = (chat?.chat as Json | undefined)?.id;
    if (typeof id === "number") {
      terminal.say(`Found your chat: ${id}`);
      return String(id);
    }
  } catch {
    // Fall through to the question: the reason is not needed, the answer below is.
  }
  terminal.say("No message found. Give the chat yourself: a number, or @channelname.");
  return terminal.ask("Telegram chat id");
}

const CHANNELS = ["telegram", "ntfy", "email", "none"];

/** What to ask for a setting, also when the catcher refuses the first answer. */
const QUESTIONS: Record<string, string> = {
  NAME: "Name of the server to buy",
  TYPES: "Wanted types with their caps, like cx43=16.00,cax31=21.00",
  LOCATIONS: "Wanted locations in order of preference",
  IMAGE: "System image",
  SSH_KEYS: "SSH keys, separated by commas",
  PROJECT_MARKER: "A server that already exists in this project",
  TELEGRAM_BOT_TOKEN: "Token of your bot",
  TELEGRAM_CHAT_ID: "Telegram chat id",
  NTFY_URL: "Address of your ntfy topic",
  EMAIL_API_TOKEN: 'Cloudflare API token with "Email Sending: Edit"',
  EMAIL_ACCOUNT_ID: "Cloudflare account id",
  EMAIL_FROM: "Sender address on your domain",
  EMAIL_TO: "Your address",
};
const SECRET = new Set(["TELEGRAM_BOT_TOKEN", "EMAIL_API_TOKEN"]);

async function notification(terminal: Terminal, fetcher: Fetch, random: (length: number) => string): Promise<Answers> {
  terminal.say("");
  terminal.say("How do you want to be told about the purchase?");
  terminal.say("  telegram  a message from your own bot");
  terminal.say("  ntfy      a push message on your phone, nothing to register");
  terminal.say("  email     an e-mail sent by Cloudflare; needs a domain on Cloudflare");
  terminal.say("  none      nothing: you look at the status page");
  let channel = "";
  while (!CHANNELS.includes(channel)) {
    channel = (await terminal.ask("Notification (telegram, ntfy, email or none)")).trim().toLowerCase();
  }
  const answers: Answers = { NOTIFY: channel };
  if (channel === "telegram") {
    terminal.say(`Create a bot with @BotFather: ${LINKS.bot}`);
    answers.TELEGRAM_BOT_TOKEN = await terminal.ask(QUESTIONS.TELEGRAM_BOT_TOKEN as string, { secret: true });
    answers.TELEGRAM_CHAT_ID = await telegramChat(terminal, fetcher, answers.TELEGRAM_BOT_TOKEN);
  } else if (channel === "ntfy") {
    const topic = `https://ntfy.sh/hetzner-catcher-${random(20)}`;
    terminal.say(`Install the ntfy app (${LINKS.ntfy}) and subscribe to the topic below.`);
    terminal.say("Whoever knows its name reads your messages, so keep it to yourself.");
    answers.NTFY_URL = await terminal.ask(QUESTIONS.NTFY_URL as string, { fallback: topic });
    const token = await terminal.ask("Access token of your ntfy account (empty for none)", { secret: true });
    if (token) answers.NTFY_TOKEN = token;
  } else if (channel === "email") {
    terminal.say(`You need a domain onboarded to Cloudflare Email Sending: ${LINKS.email}`);
    answers.EMAIL_API_TOKEN = await terminal.ask(QUESTIONS.EMAIL_API_TOKEN as string, { secret: true });
    answers.EMAIL_ACCOUNT_ID = await terminal.ask(QUESTIONS.EMAIL_ACCOUNT_ID as string);
    answers.EMAIL_FROM = await terminal.ask(QUESTIONS.EMAIL_FROM as string);
    answers.EMAIL_TO = await terminal.ask(QUESTIONS.EMAIL_TO as string);
  }
  return answers;
}

/**
 * Ask for everything. Returns settings that `loadConfig` accepts, without the prefix.
 * `random(length)` gives that many random letters and digits.
 */
export async function wizard(terminal: Terminal, fetcher: Fetch, random: (length: number) => string): Promise<Answers> {
  terminal.say("hetzner-catcher setup. Nothing is ordered and nothing is changed: this only reads.");
  terminal.say(`You need an API token of your Hetzner Cloud project with read and write access: ${LINKS.token}`);

  let api: Hetzner | undefined;
  const answers: Answers = {};
  while (!api) {
    answers.HCLOUD_TOKEN = await terminal.ask("Hetzner API token", { secret: true });
    const candidate = new Hetzner(answers.HCLOUD_TOKEN, httpSend(fetcher));
    try {
      const pricing = (await candidate.call("GET", "/pricing")).pricing as Json | undefined;
      answers.CURRENCY = String(pricing?.currency ?? "");
      api = candidate;
    } catch (error) {
      if (!(error instanceof ApiError || error instanceof Transient)) throw error;
      terminal.say(`Hetzner did not accept it (${error.message}). Try again.`);
    }
  }
  terminal.say(`The token works. Your account is billed in ${answers.CURRENCY}.`);

  answers.NAME = await terminal.ask(QUESTIONS.NAME as string);

  const offered = kinds(await listTypes(api));
  terminal.say("");
  terminal.say(`Server types, cheapest first, net per month in ${answers.CURRENCY}:`);
  for (const kind of offered) {
    const stock = kind.inStock ? "in stock now" : "sold out now";
    terminal.say(`  ${kind.name.padEnd(8)} ${money(kind.price).padStart(8)}  ${stock.padEnd(12)}  ${kind.size}`);
  }
  const wanted = (await terminal.ask("Which types do you want, best first (like cx43,cax31)"))
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const pairs: string[] = [];
  const places: string[] = [];
  for (const name of wanted) {
    const kind = offered.find((entry) => entry.name === name);
    const suggestion = kind ? capFor(kind.price) : undefined;
    const cap = await terminal.ask(`Highest price you accept for ${name}, net per month`, { fallback: suggestion });
    pairs.push(`${name}=${cap}`);
    for (const place of kind?.locations ?? []) if (!places.includes(place)) places.push(place);
  }
  answers.TYPES = pairs.join(",");
  answers.LOCATIONS = await terminal.ask(QUESTIONS.LOCATIONS as string, { fallback: places.join(",") });
  answers.IMAGE = await terminal.ask(QUESTIONS.IMAGE as string, { fallback: "ubuntu-24.04" });

  const keys = names((await api.call("GET", "/ssh_keys")).ssh_keys);
  if (keys.length === 0) terminal.say(`This project has no SSH key yet. Upload one first: ${LINKS.sshKeys}`);
  else terminal.say(`SSH keys in this project: ${keys.join(", ")}`);
  answers.SSH_KEYS = await terminal.ask(QUESTIONS.SSH_KEYS as string, { fallback: keys.join(",") });

  const servers = names((await api.call("GET", "/servers")).servers);
  if (servers.length) {
    terminal.say("To prove later that the token belongs to this project, name a server that already exists in it.");
    const marker = await terminal.ask(QUESTIONS.PROJECT_MARKER as string, { fallback: servers[0] });
    if (marker) answers.PROJECT_MARKER = marker;
  }

  Object.assign(answers, await notification(terminal, fetcher, random));
  answers.ADMIN_KEY = random(Math.max(32, ADMIN_KEY_LENGTH));

  // One set of rules: whatever the catcher itself would refuse is asked again here.
  for (;;) {
    const loaded = loadConfig(Object.fromEntries(Object.entries(answers).map(([key, value]) => [PREFIX + key, value])));
    if ("config" in loaded) return answers;
    for (const problem of loaded.errors) {
      terminal.say(`Not usable: ${problem}`);
      const setting = Object.keys(QUESTIONS).find((key) => problem.startsWith(`${PREFIX}${key} `));
      if (!setting) throw new Error(problem);
      answers[setting] = await terminal.ask(QUESTIONS[setting] as string, { secret: SECRET.has(setting) });
    }
  }
}

/**
 * The settings as a dotenv file, every value in single quotes. Wrangler replaces `$NAME` even
 * there, so a value with a dollar sign is refused instead of being uploaded changed.
 */
export function envFile(answers: Answers): string {
  const lines = Object.entries(answers).map(([key, value]) => {
    if (/['$\n\r]/.test(value)) {
      throw new Error(`${PREFIX}${key} holds a quote, a dollar sign or a line break and cannot be written to .env`);
    }
    return `${PREFIX}${key}='${value}'`;
  });
  return `# Settings of hetzner-catcher, written by npm run setup. Never commit this file.\n${lines.join("\n")}\n`;
}
