import { adminKey } from "./catcher";
import { LANGS, type Lang, pick } from "./i18n";
import { type Answer, Catcher, running } from "./object";
import {
  failedPage,
  formPage,
  historyPage,
  keyPage,
  lockedPage,
  loginPage,
  readFilter,
  serversPage,
  statusPage,
  tokenPage,
} from "./page";
import { runtime } from "./runtime";
import type { Form } from "./wizard";

export { Catcher };

const COOKIE = "__Host-session";
const LANG_COOKIE = "lang";
const YEAR = 365 * 86_400;
const SESSION_SECONDS = 12 * 3600;
const ACTIONS = ["preflight", "arm", "disarm", "reset", "rehearsal"] as const;
type Action = (typeof ACTIONS)[number];
/** Actions that spend money ask for a ticked box, and the Worker checks it too. */
const CONFIRMED: readonly Action[] = ["arm", "rehearsal"];

const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  // Not "no-referrer": with it a browser posts the forms of this very page with "Origin: null".
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

function html(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8", ...headers },
  });
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
}

function redirect(headers: Record<string, string> = {}, location = "/"): Response {
  return new Response(null, { status: 303, headers: { ...HEADERS, Location: location, ...headers } });
}

function cookieValue(request: Request, name: string): string | undefined {
  return (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/** The setup pages. While the catcher runs they all answer "Pause first", and nothing is read from Hetzner. */
async function setup(
  request: Request,
  lang: Lang,
  path: string,
  catcher: DurableObjectStub<Catcher>,
): Promise<Response> {
  const post = request.method === "POST";
  const view = await catcher.view();
  if (running(view.state)) return html(409, lockedPage(lang));
  if (post && path === "/setup/delete") {
    const answer = await catcher.deleteSettings();
    return html(200, statusPage(lang, await catcher.view(), answer));
  }
  const saved = view.settings.present;
  if (!post && path === "/setup/token") return html(200, tokenPage(lang, saved));
  let notice: Answer | undefined;
  if (post && path === "/setup/token") {
    const token = (await request.formData()).get("token");
    notice = await catcher.setupToken(typeof token === "string" ? token : "");
    if (!notice.ok) return html(200, tokenPage(lang, saved, notice));
  } else if (post && path === "/setup") {
    const fields = new Map<string, string[]>();
    for (const [name, value] of await request.formData()) {
      if (typeof value !== "string") continue;
      const values = fields.get(name) ?? [];
      values.push(value);
      fields.set(name, values);
    }
    const form: Form = Object.fromEntries(fields);
    notice = await catcher.saveSetup(form);
    if (notice.ok && !form.find) return html(200, statusPage(lang, await catcher.view(), notice));
  } else if (post || path !== "/setup") {
    return text(404, "not found");
  }
  const data = await catcher.setup();
  if (data.step === "locked") return html(409, lockedPage(lang));
  if (data.step === "failed") return html(502, failedPage(lang, data.say));
  if (data.step === "token") return html(200, tokenPage(lang, saved, data.notice ?? notice));
  const zone = (request.cf as { timezone?: unknown } | undefined)?.timezone;
  return html(200, formPage(lang, { ...data, zone: typeof zone === "string" ? zone : undefined }, notice));
}

/** The server list, and its buttons that put a type on the catch list or take it off. */
async function servers(request: Request, lang: Lang, url: URL, catcher: DurableObjectStub<Catcher>): Promise<Response> {
  if (request.method === "GET") {
    if (url.pathname !== "/servers") return text(404, "not found");
    return html(200, serversPage(lang, await catcher.servers(), readFilter(url.searchParams), url.search));
  }
  const add = url.pathname === "/servers/add";
  if (!add && url.pathname !== "/servers/remove") return text(404, "not found");
  const form = await request.formData();
  const type = form.get("type");
  const back = form.get("back");
  const answer = await catcher.catchList(typeof type === "string" ? type : "", add);
  // Back to the same filters: only the query string of this page is taken from the form.
  const search = typeof back === "string" && back.startsWith("?") ? back : "";
  const query = new URLSearchParams(search);
  return html(200, serversPage(lang, await catcher.servers(), readFilter(query), search, answer));
}

const encoder = new TextEncoder();

async function digest(value: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", encoder.encode(value));
}

/** Compare two secrets without telling by the time taken where they differ. */
async function same(left: string, right: string): Promise<boolean> {
  return crypto.subtle.timingSafeEqual(await digest(left), await digest(right));
}

async function sign(key: string, expires: number): Promise<string> {
  const secret = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign("HMAC", secret, encoder.encode(`session:${expires}`));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The session is a signed expiry time: nothing is stored, so checking it needs no Durable Object. */
async function signedIn(request: Request, key: string): Promise<boolean> {
  const value = cookieValue(request, COOKIE);
  const [expires = "", signature = ""] = value?.split(".") ?? [];
  if (!/^\d{1,12}$/.test(expires) || Number(expires) * 1000 <= runtime.now()) return false;
  return same(signature, await sign(key, Number(expires)));
}

function cookie(value: string, age: number): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
}

function act(catcher: DurableObjectStub<Catcher>, action: Action): Promise<Answer> {
  if (action === "preflight") return catcher.preflight();
  if (action === "arm") return catcher.arm();
  if (action === "disarm") return catcher.disarm();
  if (action === "reset") return catcher.reset();
  return catcher.rehearse();
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const settings = env as unknown as Record<string, unknown>;
    const post = request.method === "POST";
    if (!post && request.method !== "GET") return text(405, "method not allowed");
    // The language link of every page: keep the choice for a year and show the same page again.
    const chosen = url.searchParams.get("lang");
    if (!post && chosen !== null) {
      url.searchParams.delete("lang");
      const known = (LANGS as readonly string[]).includes(chosen);
      const set: Record<string, string> = known
        ? { "Set-Cookie": `${LANG_COOKIE}=${chosen}; Path=/; Max-Age=${YEAR}; Secure; SameSite=Lax` }
        : {};
      // One leading slash only: "//other.example/" would send the browser to another site.
      return redirect(set, `${url.pathname.replace(/^\/+/, "/")}${url.search}`);
    }
    const lang = pick(cookieValue(request, LANG_COOKIE), request.headers.get("Accept-Language"));
    const key = adminKey(settings);
    if (!key) return html(503, keyPage(lang));

    // A form on another site must not be able to press a button here.
    if (post && request.headers.get("Origin") !== url.origin) return text(403, "cross-site request refused");

    if (post && url.pathname === "/login") {
      const given = (await request.formData()).get("key");
      if (typeof given !== "string" || !(await same(given.trim(), key))) return html(401, loginPage(lang, true));
      const expires = Math.floor(runtime.now() / 1000) + SESSION_SECONDS;
      return redirect({ "Set-Cookie": cookie(`${expires}.${await sign(key, expires)}`, SESSION_SECONDS) });
    }

    // Everything below this line is for the operator. Without a session the Durable Object is
    // never touched, so a stranger cannot spend its daily quota.
    if (!(await signedIn(request, key))) {
      return !post && url.pathname === "/" ? html(200, loginPage(lang, false)) : text(401, "sign in first");
    }
    if (post && url.pathname === "/logout") return redirect({ "Set-Cookie": cookie("", 0) });

    const catcher = env.CATCHER.getByName("catcher");
    if (!post && url.pathname === "/") return html(200, statusPage(lang, await catcher.view()));
    if (!post && url.pathname === "/history")
      return html(200, historyPage(lang, await catcher.history(), runtime.now()));
    if (url.pathname === "/servers" || url.pathname.startsWith("/servers/"))
      return servers(request, lang, url, catcher);
    if (!post && url.pathname === "/status.json") {
      const { state, alarmAt, now, settings: stored } = await catcher.view();
      return Response.json({ state, alarmAt, now, setUp: stored.present, errors: stored.errors }, { headers: HEADERS });
    }
    if (url.pathname === "/setup" || url.pathname.startsWith("/setup/"))
      return setup(request, lang, url.pathname, catcher);
    const action = ACTIONS.find((name) => post && url.pathname === `/${name}`);
    if (!action) return text(404, "not found");
    const confirmed = !CONFIRMED.includes(action) || (await request.formData()).get("confirm") === "yes";
    const refused: Answer = {
      ok: false,
      message: "Tick the box to confirm an action that spends money.",
      say: [{ text: "Tick the box to confirm an action that spends money." }],
    };
    const answer = confirmed ? await act(catcher, action) : refused;
    return html(200, statusPage(lang, await catcher.view(), answer));
  },

  async scheduled(_controller, env): Promise<void> {
    await env.CATCHER.getByName("catcher").watchdog();
  },
} satisfies ExportedHandler<Env>;
